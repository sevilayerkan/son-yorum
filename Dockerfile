# syntax=docker/dockerfile:1

# Production image for the one Node process and the matching static client.
# Runtime secrets stay in the container environment. Never add DATABASE_URL,
# ADMIN_TOKEN, POSTGRES_PASSWORD, or TRUSTED_PROXIES as build arguments.

ARG NODE_VERSION=24
ARG PNPM_VERSION=11.24.0

FROM node:${NODE_VERSION}-bookworm-slim AS build
ARG PNPM_VERSION
ARG RELEASE_ID=local
# Public browser configuration. VITE_CF_BEACON is the Cloudflare beacon token.
# It is not a server secret. The Docker argument name avoids the word "token"
# so BuildKit does not classify this public value as a secret.
ARG VITE_GA_MEASUREMENT_ID=
ARG VITE_CF_BEACON=
ENV CI=true \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /src
RUN corepack enable \
    && corepack prepare "pnpm@${PNPM_VERSION}" --activate \
    && test "$(pnpm --version)" = "${PNPM_VERSION}"

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/bots/package.json packages/bots/package.json
COPY packages/content/package.json packages/content/package.json
COPY packages/engine/package.json packages/engine/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN node -e "const expected='pnpm@'+process.argv[1]; if (require('./package.json').packageManager!==expected) { console.error('packageManager does not match '+expected); process.exit(1); }" "${PNPM_VERSION}"
RUN pnpm install --frozen-lockfile

COPY . .
RUN if [ -n "$VITE_GA_MEASUREMENT_ID" ] && ! printf '%s' "$VITE_GA_MEASUREMENT_ID" | grep -Eq '^G-[A-Z0-9]{6,20}$'; then \
      echo "VITE_GA_MEASUREMENT_ID is not a public measurement id."; exit 1; \
    fi \
    && if [ -n "$VITE_CF_BEACON" ] && ! printf '%s' "$VITE_CF_BEACON" | grep -Eq '^[A-Za-z0-9_-]{16,64}$'; then \
      echo "VITE_CF_BEACON is not a public beacon token."; exit 1; \
    fi \
    && : > apps/web/.env.production \
    && if [ -n "$VITE_GA_MEASUREMENT_ID" ]; then printf '%s\n' "VITE_GA_MEASUREMENT_ID=${VITE_GA_MEASUREMENT_ID}" >> apps/web/.env.production; fi \
    && if [ -n "$VITE_CF_BEACON" ]; then printf '%s\n' "VITE_CF_WEB_ANALYTICS_TOKEN=${VITE_CF_BEACON}" >> apps/web/.env.production; fi \
    && if [ -z "$VITE_GA_MEASUREMENT_ID" ]; then unset VITE_GA_MEASUREMENT_ID; fi \
    && if [ -z "$VITE_CF_BEACON" ]; then unset VITE_CF_BEACON; fi \
    && pnpm --filter @son-yorum/server build \
    && pnpm --filter @son-yorum/web build \
    && rm -f apps/web/.env.production
RUN node --input-type=module <<'NODE'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const id = process.env.RELEASE_ID ?? '';
if (!/^[A-Za-z0-9._-]{1,80}$/.test(id)) {
  console.error('Invalid RELEASE_ID');
  process.exit(1);
}
writeFileSync('RELEASE', `${id}\n`);
writeFileSync('apps/web/dist/release.json', `${JSON.stringify({ release: id })}\n`);
const bundle = readdirSync('apps/web/dist/assets').find(
  (name) => name.startsWith('index-') && name.endsWith('.js'),
);
if (bundle === undefined) {
  console.error('Missing web bundle');
  process.exit(1);
}
const js = readFileSync(`apps/web/dist/assets/${bundle}`, 'utf8');
if (js.includes('localhost:3001')) {
  console.error('Production bundle points at localhost:3001');
  process.exit(1);
}
NODE
RUN pnpm --filter @son-yorum/server deploy --legacy --prod /out \
    && rm -rf /out/dist \
    && cp -a apps/server/dist /out/dist \
    && mkdir -p /out/web \
    && cp -a apps/web/dist/. /out/web/ \
    && cp RELEASE /out/RELEASE \
    && node --check /out/dist/index.js \
    && node --input-type=module -e "import { lstatSync, readdirSync, readlinkSync } from 'node:fs'; import { join } from 'node:path'; const walk=(dir)=>{ for (const name of readdirSync(dir)) { const path=join(dir,name); const stat=lstatSync(path); if (stat.isSymbolicLink()) { const target=readlinkSync(path); if (target.startsWith('/') && !target.startsWith('/out')) { console.error('Dependency escapes the image: '+path+' -> '+target); process.exit(1); } } else if (stat.isDirectory()) walk(path); } }; walk('/out/node_modules');"

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ARG RELEASE_ID=local
ARG IMAGE_SOURCE=
RUN apt-get update \
    && apt-get install -y --no-install-recommends tini \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=node:node /out /app
USER node
ENV NODE_ENV=production \
    PORT=3001
EXPOSE 3001
LABEL org.opencontainers.image.title="son-yorum" \
      org.opencontainers.image.description="Son Yorum server and the matching static client" \
      org.opencontainers.image.revision="${RELEASE_ID}" \
      org.opencontainers.image.source="${IMAGE_SOURCE}"
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3001/health').then((response)=>process.exit(response.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/index.js"]
