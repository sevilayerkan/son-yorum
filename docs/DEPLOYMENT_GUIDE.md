# Deployment

This guide prepares a private beta of Son Yorum on one Ubuntu 24.04 VM. It does not provision that VM, buy a certificate, change Cloudflare, or publish an image.

Three states stay separate:

- **Repository.** The image definition, Compose file, Nginx templates, backup scripts, and the GHCR workflow are in this repository.
- **Local verification.** A Docker stack on a developer machine. Results from that run are in the verification record at the end of this file and in `PROJECT_STATUS.md`. A Windows Docker Desktop result is not an Ubuntu result.
- **Cloud.** Google Compute Engine, Certbot on the VM, Cloudflare, and GHCR are not deployed by this repository. Nothing below claims that those services accepted a request.

The initial machine size is an `e2-medium` (2 vCPU, 4 GB memory). An `e2-micro` is a later experiment. Container stats from a laptop do not show that the micro size is enough.

The VM will also serve two other static sites. This application does not own ports 80 and 443. Its Nginx file is one more `server_name`.

## Architecture

```text
Browser
  -> Cloudflare proxy (orange cloud)
  -> host Nginx on 443, alongside the other sites
  -> 127.0.0.1:3001
  -> one app container (Node 24, tini, user node)
  -> postgres:5432 on the Compose network only
```

One Node process owns rooms, timers, and sockets. A second replica is not a supported deploy. PostgreSQL 17 keeps rooms, events, command receipts, feedback, and analytics. The static client is built into the same image as the server and is copied out to a versioned host directory. Nginx serves that directory and proxies `/health`, `/feedback`, `/admin/api/`, and `/socket.io/`.

The image listens on all interfaces inside the container. Compose publishes that port on the host loopback only. PostgreSQL has no published port.

`TRUSTED_PROXIES` is the address the app actually sees for a connection that arrived through the published port. Do not copy `127.0.0.1` from a diagram. Run `deploy/measure-proxy-peer.sh` on the machine that will run Nginx and use the `host-published` value. An IPv4-mapped address `::ffff:a.b.c.d` is configured as `a.b.c.d`. The `direct-container` value is a neighbor on the bridge. Do not trust it.

Nginx turns `CF-Connecting-IP` into `$remote_addr` only when the TCP peer is in the Cloudflare ranges shipped in `deploy/nginx/snippets/`. It then sets `X-Forwarded-For` to that address, replacing whatever the client sent. The Node process trusts only `TRUSTED_PROXIES`, so a spoofed forwarding header from any other peer is ignored.

## Required configuration

Development keeps using `.env` and `docker compose up`. Production uses a different file and a different Compose file.

On the VM:

```bash
sudo install -m 600 /dev/null /opt/son-yorum/.env.production
sudo editor /opt/son-yorum/.env.production
```

Start from `deploy/env.production.example`. `deploy/deploy.sh` refuses `change-me-local-only` and `replace-me`.

| Variable | Role |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database role. The password must be URL-safe (`openssl rand -hex 24`). |
| `DATABASE_URL` | `postgres://USER:PASSWORD@postgres:5432/DATABASE`. The host name is the Compose service, not localhost. |
| `SON_YORUM_IMAGE` | `ghcr.io/<owner>/<repo>@sha256:<digest>` or a `sha-<commit>` tag. Never a floating tag. |
| `CORS_ORIGINS` | `https://sonyorum.notdepressed.dev` |
| `TRUSTED_PROXIES` | The measured host-published peer. |
| `ADMIN_TOKEN` | Optional. Empty disables `/admin`. At least 32 characters (`openssl rand -hex 32`). |
| `APP_PORT` | Host loopback port. Default `3001`. |
| `BACKUP_RETENTION_DAYS` | Default 14. This is the dump file lifetime, not the analytics lifetime. |
| `ANALYTICS_RETENTION_DAYS` | Default 365. Closed analytics rooms older than this are deleted from `closed_at`. Open rooms stay. Set the variable to override the default. |

`VITE_GA_MEASUREMENT_ID` and `VITE_CF_WEB_ANALYTICS_TOKEN` are not runtime variables. They are optional public build inputs. Leave them unset. The image then ships with analytics off.

## Docker and Compose

The development file is still `docker-compose.yml`. It only starts PostgreSQL and still publishes `127.0.0.1:5432`.

Production:

```bash
docker build -t son-yorum:local --build-arg RELEASE_ID=local .
docker compose -f docker-compose.production.yml --env-file .env.production up -d
docker compose -f docker-compose.production.yml --env-file .env.production ps
```

`RELEASE_ID=local` is for a lab image. `deploy/deploy.sh` accepts it only when `SON_YORUM_ALLOW_LOCAL=1`. A production build uses the commit SHA. The workflow passes that SHA. Do not pass `DATABASE_URL`, `ADMIN_TOKEN`, `POSTGRES_PASSWORD`, or `TRUSTED_PROXIES` as build arguments.

Public analytics, when you choose to enable them later:

```bash
docker build -t son-yorum:lab \
  --build-arg RELEASE_ID="$(git rev-parse HEAD)" \
  --build-arg VITE_GA_MEASUREMENT_ID="G-XXXXXXXXXX" \
  --build-arg VITE_CF_BEACON="<public beacon token>" .
```

`VITE_CF_BEACON` is the Dockerfile name for the public Cloudflare beacon token. It is written into the static bundle and is not a server secret. BuildKit flags an argument whose name contains `token`, so the argument uses this shorter name. The GitHub variable keeps the name `VITE_CF_WEB_ANALYTICS_TOKEN`.

The image runs `tini` as PID 1 and Node as the `node` user. `SIGTERM` runs the existing graceful shutdown: room queues drain, sockets close, then the pool ends. Compose waits 30 seconds.

Publish the static files from the same image:

```bash
sudo mkdir -p /var/www/son-yorum
WEB_ROOT=/var/www/son-yorum deploy/publish-frontend.sh ghcr.io/<owner>/<repo>@sha256:<digest>
```

The script copies `/app/web` to `/var/www/son-yorum/releases/<release-id>/`. It refuses the copy when `/app/RELEASE` and `release.json` differ. `deploy/deploy.sh` points `/var/www/son-yorum/current` at that directory only after `/health` returns `{"status":"ok"}`. Nginx's root is the symlink, so the files and the process come from one image.

## GHCR workflow

`.github/workflows/ci.yml` is unchanged in its quality gates: frozen install, format, lint, typecheck, test, build. It can also be called by the release workflow.

`.github/workflows/release-image.yml` runs only on a manual dispatch or on a `v*.*.*` tag. It does not run on pull requests and it does not deploy. The quality job runs first. The publish job then pushes to `ghcr.io/<owner>/<repo>` with `contents: read` and `packages: write`.

Tags:

- `sha-<full commit sha>` on every publish
- the git tag, when the run is a tag push
- the dispatch input, when it matches `v1.2.3`

A floating `latest` tag is not pushed. Enable immutable tags on the GHCR package as well. `deploy/deploy.sh` still records the digest it pulled, so a moved tag does not change an already recorded release.

Optional analytics values are GitHub Actions repository variables, not secrets. They can appear in the build log and in the JavaScript bundle. Do not put a database password, `ADMIN_TOKEN`, or a GA4 API secret in those variables.

There is no workflow that SSHes to the VM. Deployment is `deploy/deploy.sh` on the host, run by a person.

## Ubuntu setup

Target: Ubuntu 24.04 LTS, Docker Engine, and the Docker Compose plugin. Nginx and Certbot come from Ubuntu so they can serve the other sites on the same ports.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl nginx certbot
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo nginx -v
```

Ubuntu 24.04's Nginx is 1.24. The site file uses `listen 443 ssl http2;` for that version. Confirm `ngx_http_realip_module` and `ngx_http_geo_module` are in `nginx -V`. The stock `nginx` package includes both.

Clone the repository to `/opt/son-yorum`. Create `.env.production` as above. Do not install a host Node for the game. The process lives in the image.

Log in to GHCR once, with a token that can pull packages:

```bash
docker login ghcr.io
```

Then measure the peer and deploy. The first deploy also creates the Docker volume `son-yorum-production_postgres-data`.

## Nginx and Certbot

Certificates do not exist on a new VM. Start with the bootstrap file only.

```bash
sudo mkdir -p /var/www/certbot /var/www/son-yorum /etc/nginx/snippets
sudo cp deploy/nginx/snippets/* /etc/nginx/snippets/
sudo cp deploy/nginx/sonyorum.bootstrap.conf /etc/nginx/sites-available/sonyorum.notdepressed.dev
sudo ln -s /etc/nginx/sites-available/sonyorum.notdepressed.dev /etc/nginx/sites-enabled/sonyorum.notdepressed.dev
sudo nginx -t && sudo systemctl reload nginx
```

The bootstrap server answers `/.well-known/acme-challenge/` and returns 404 for everything else. It is not the default server, so the other sites keep their own `server_name`.

Issue the certificate after the DNS name points at the VM:

```bash
sudo certbot certonly --webroot -w /var/www/certbot -d sonyorum.notdepressed.dev
```

Confirm the files exist:

```bash
sudo test -f /etc/letsencrypt/live/sonyorum.notdepressed.dev/fullchain.pem && echo cert-present
```

Switch to the HTTPS file. Disable the bootstrap file first so two servers do not both claim port 80.

```bash
sudo rm /etc/nginx/sites-enabled/sonyorum.notdepressed.dev
sudo cp deploy/nginx/sonyorum.https.conf /etc/nginx/sites-available/sonyorum.notdepressed.dev
sudo ln -s /etc/nginx/sites-available/sonyorum.notdepressed.dev /etc/nginx/sites-enabled/sonyorum.notdepressed.dev
sudo nginx -t && sudo systemctl reload nginx
```

Load `https://sonyorum.notdepressed.dev` and confirm the certificate name. Only after that response succeeds, enable HSTS. The shipped `son-yorum-optional-hsts.conf` is empty, and every location includes it, so the header is absent until you replace that file:

```bash
sudo cp /etc/nginx/snippets/son-yorum-hsts.conf /etc/nginx/snippets/son-yorum-optional-hsts.conf
sudo nginx -t && sudo systemctl reload nginx
```

The header is `Strict-Transport-Security: max-age=15552000`. It does not set `includeSubDomains` or `preload`.

Renewal check:

```bash
sudo certbot renew --dry-run
```

Install a deploy hook so a real renewal reloads Nginx:

```bash
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh >/dev/null <<'EOF'
#!/bin/sh
systemctl reload nginx
EOF
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

`certbot renew --dry-run` does not run deploy hooks. After the first real renewal, confirm Nginx still serves the new certificate.

The HTTPS server returns 403 unless the TCP peer is in the Cloudflare ranges. Direct requests to the origin IP fail that check on purpose. Let's Encrypt HTTP-01 stays on port 80, which does not use that check. With the Cloudflare proxy enabled, the HTTP-01 request reaches the origin from a Cloudflare address.

Refresh the ranges when Cloudflare publishes a new list:

```bash
deploy/nginx/refresh-cloudflare-ips.sh
sudo cp deploy/nginx/snippets/son-yorum-cloudflare-*.conf /etc/nginx/snippets/
sudo nginx -t && sudo systemctl reload nginx
```

The lists in the repository were fetched on 12 December 2026 from `https://www.cloudflare.com/ips-v4` and `https://www.cloudflare.com/ips-v6`.

Socket.IO's default ping interval is 25 seconds. The proxy read timeout is 75 seconds so a quiet socket is not cut between pings. `/assets/` is cached as immutable. HTML, `/health`, `/feedback`, `/admin/api/`, `/release.json`, and `/socket.io/` are not.

## Cloudflare

Create an `A` record for `sonyorum.notdepressed.dev` to the VM address and proxy it (orange cloud). Set SSL/TLS to **Full (strict)** after the origin certificate exists. Flexible mode sends users HTTPS and talks to the origin over HTTP; do not use it.

Confirm WebSockets are enabled for the zone. Add cache rules:

- Cache `/assets/*`.
- Bypass `/socket.io/*`, `/admin/*`, `/health`, `/feedback`, and HTML.

Leave automatic Web Analytics injection off. The app loads the beacon itself, only on public pages, and never on `/room` or a URL that contains `code=`. Bot Fight Mode and "I'm Under Attack" can break the socket. Exclude `/socket.io/` or keep those features off for this host until a real game connects through the proxy.

The HTTPS vhost rejects peers that are not in the Cloudflare ranges. That is the origin lock for this site. It does not apply to the other sites' `server_name`s.

## Firewall

On the VPC firewall:

- Allow TCP 22 from the administrator's address only.
- Allow TCP 80 and 443 from the internet while the other two sites are not behind Cloudflare. Restricting 80 and 443 to Cloudflare ranges would block visitors to those sites.
- Do not allow TCP 3001 or 5432 from anywhere.

If every site on the VM later sits behind Cloudflare, the 80/443 rules can be narrowed to the same published ranges. Until then, the Son Yorum vhost's 403 is what rejects a direct connection to this host name.

Docker on Ubuntu inserts its own iptables rules. A port published on `0.0.0.0` can bypass UFW. This Compose file publishes `127.0.0.1` only, and it does not publish PostgreSQL. Do not add a public port mapping to debug the database.

UFW can still allow 22, 80, and 443. It is not a substitute for the loopback bind.

## Secret management

`.env.production` is mode 600 and is not committed. `.env.example` and `deploy/env.production.example` contain placeholders only.

The database URL and `ADMIN_TOKEN` are container environment, so `docker inspect` on the host shows them to root. That is the single-VM model. They are not image layers, GitHub secrets, or build arguments.

`GITHUB_TOKEN` in the release workflow is the registry credential. GitHub masks it. The workflow has no production SSH key.

Rotating the database password means `ALTER USER` inside PostgreSQL, then editing `DATABASE_URL`, then recreating the app container. Rotating `ADMIN_TOKEN` is an env edit and an app recreate. Existing admin sessions end when the process restarts because they are in memory.

## Backup and restore

`deploy/backup.sh` runs `pg_dump --format=custom` inside the PostgreSQL container over the local socket. It does not put the password on the command line and it does not print it. The archive is mode 600 under `/var/backups/son-yorum/` (override with `BACKUP_DIR`). Files older than `BACKUP_RETENTION_DAYS` are deleted. The script prints the new path and nothing else.

The dump includes the whole application database: `rooms`, `room_events`, `command_receipts`, `feedback`, `analytics_rooms`, `analytics_games`, `analytics_special_stats`, `analytics_comment_wins`, `analytics_tweet_stats`, and `schema_migrations`.

`deploy/backup.cron.example` is a root cron line for 03:15 UTC. The commented `scp` line copies the newest dump to a machine you already administer. It does not create a bucket or a disk.

Restore refuses `POSTGRES_DB`, `postgres`, `template0`, and `template1`. It also refuses a database that already exists. It does not drop the production database.

```bash
CONFIRM_RESTORE=restore-into-son_yorum_restore_drill \
  deploy/restore.sh /var/backups/son-yorum/son-yorum-<stamp>.dump son_yorum_restore_drill
```

The script prints row counts only. It does not print feedback text, emails, or snapshots.

Disaster recovery keeps the broken database in place:

1. Stop the app: `docker compose -f docker-compose.production.yml --env-file .env.production stop app`
2. Restore into a new name, as above.
3. Point `POSTGRES_DB` and `DATABASE_URL` at that new name and start the app.

Renaming databases so the original name is reused is a manual `ALTER DATABASE` you type while the app is stopped. The scripts do not do it.

A backup command is not evidence that the dump can be read. The verification record has to include a restore into an isolated database and a comparison of room, analytics, and feedback rows.

## Deployment and rollback

`deploy/deploy.sh <image>` on the VM:

1. Checks the env file and refuses a floating tag.
2. Starts PostgreSQL if needed.
3. Writes a pre-deploy dump.
4. Pulls a registry image, or uses a local image only when `SON_YORUM_ALLOW_LOCAL=1`.
5. Pins a registry image to its digest.
6. Publishes matching static files to `releases/<id>/` without switching the symlink yet.
7. Stops the app with SIGTERM and a 30 second grace period.
8. Starts the new container. Migrations run before the process listens. Each migration is one transaction. There is no down migration.
9. Requires `GET /health` on the loopback port to return `{"status":"ok"}`.
10. Points `current` at the new directory and checks `/app/RELEASE` against `release.json`.
11. Reloads Nginx unless `SKIP_NGINX_RELOAD=1`.

On a failed health check the script starts the previous image again when one was recorded. It does not restore the database. A migration that already committed stays committed.

`deploy/rollback.sh` reads `/var/lib/son-yorum/release-state` and deploys `previous_image` again. Same rule: the schema is not rolled back. If the old image cannot boot on the new schema, restore the pre-deploy dump into a new database and point the env file at it.

Do not run `docker compose up --scale app=2`.

## Production smoke test checklist

Run this on the VM after the first real deploy. Local results do not check the boxes.

- `https://sonyorum.notdepressed.dev/health` returns `{"status":"ok"}` through Cloudflare.
- The certificate name is `sonyorum.notdepressed.dev`.
- Two browsers on two networks create a room, the guest waits for approval, and both see their own hands.
- Refresh resumes the same seat.
- `GET /socket.io/?EIO=4&transport=polling` returns an Engine.IO open packet, and the game socket upgrades.
- A forged `X-Forwarded-For` or `CF-Connecting-IP` from outside Cloudflare does not change the rate-limit bucket.
- `/admin` login sets `Secure` on `sy_admin`. Logout makes the next report 401.
- Security headers are present on `/` and still present on `/health` and `/admin/api/`.
- HTML and `/admin/api/` send `no-store` or `no-cache`, not a long cache.
- `release.json` matches `docker compose exec app cat /app/RELEASE`.
- A dump restores into a new database and the counts match.
- `ss` or the cloud firewall shows 3001 and 5432 closed from the internet.
- HSTS is present only after the HTTPS check above, and only after the optional file was replaced.

## Analytics verification

GA4 and Cloudflare stay off when the build arguments are empty. The production image for the beta should be built that way.

The browser client sends `GET /g/collect`. That is not Google's documented Measurement Protocol (`POST /mp/collect` with an API secret) and it is not `gtag.js`. The compatibility note is in `docs/ANALYTICS_DESIGN.md`. Do not treat a local network request as proof that Google or Cloudflare stored the event.

OBS-002 stays open until a real property shows the payload. Before enabling either tool:

1. Turn off GA4 enhanced measurement. The client cannot turn it off.
2. Leave Cloudflare automatic injection off.
3. Accept consent. Confirm a page view uses `/a/<page_name>` and contains no room code, nickname, token, hand, or message.
4. Reject consent. Confirm later navigations add no collect request and the beacon frame is gone.
5. Open `/room/<code>` and `/admin`. Confirm no Google or Cloudflare request.
6. Change the theme and one seasonal setting. Confirm `theme_changed` and `appearance_setting_changed` carry only the allowlisted parameters.
7. In GA4 DebugView and the Cloudflare Web Analytics dashboard, confirm the provider shows that same page name. A browser request without a provider record does not close OBS-002.

## Known limitations

- One process. Horizontal scaling is unsupported.
- Migrations are forward only. Image rollback does not undo them.
- A `SIGKILL` or a power loss does not extend pause clocks for the gap before the next boot.
- The hand-rolled GA4 client can be ignored by Google. OBS-002 is open.
- Legal text is still a draft. Card text is still waiting for review.
- Host CPU, host memory, and a historical uptime percentage are not measured by the process.
- `e2-micro` is not sized by this repository.
- The Cloudflare IP file is a snapshot. Refresh it when Cloudflare changes the list.
- Local Nginx in `deploy/docker-compose.local-proxy.yml` is a lab proxy. It is not installed on the VM, and its HSTS mount is only there so the header can be observed. The file copied to the VM leaves HSTS off until the step above.

## Local verification record

Recorded on 13 December 2026 on a Windows machine with Docker Desktop 29.10.1 and Compose v5.8.1. Host Nginx is not installed. The proxy was `nginx:1.24-alpine`. This is not an Ubuntu deploy and not a cloud deploy.

- The production image built. The process user is `node` (uid 1000). PID 1 is `tini`. `/app/RELEASE` and `/app/web/release.json` both say `local`.
- `deploy/measure-proxy-peer.sh` printed `host-published 172.30.120.1` and `direct-container 172.30.120.3`. `TRUSTED_PROXIES` was set to `172.30.120.1`.
- Compose started PostgreSQL 17 and the app. Migrations `001_init`, `002_feedback`, and `003_analytics` are applied. `GET /health` inside the app container returned `{"status":"ok"}`.
- PostgreSQL has no published port. The app publish is `127.0.0.1:3001`. A development `tsx` process was already listening on `0.0.0.0:3001`, so a connection to the LAN address `192.168.1.173:3001` reached that process. Ports 5432, 8088, and 8443 were closed on that LAN address. Docker's own listeners for 3001, 8088, and 8443 were `127.0.0.1`.
- Nginx on `127.0.0.1:8088` served the frontend, `/room/6CVJKG`, `/health`, and `/admin/api/session`. Hashed `/assets/` used `Cache-Control: public, max-age=31536000, immutable`. HTML used `no-cache`. `/health`, `/admin/api/session`, and `/socket.io/` used `no-store`. The security headers, including the CSP, were present on those locations. The lab proxy mounts the HSTS file over the empty optional include, so the lab responses also sent `Strict-Transport-Security: max-age=15552000`. The file copied for the VM does not, until the HTTPS step in this guide.
- `nginx -t` passed for `sonyorum.bootstrap.conf` and `sonyorum.https.conf` inside `nginx:1.24-alpine`. A request to the HTTPS vhost from a non-Cloudflare peer returned 403, including when `CF-Connecting-IP` was set to `104.16.0.5`. Port 80 returned 301 for `/` and 404 for a missing ACME file. No request was sent from a published Cloudflare address, so the allow path is not verified.
- Socket.IO polling returned an Engine.IO open packet. A websocket-only client and a polling-only client both connected through Nginx.
- Two containers sent the same spoofed `X-Forwarded-For` and `CF-Connecting-IP` through Nginx. Each received `201,201,201,201,201,429`. A container that connected straight to the app address sent five requests with one spoofed address and a sixth with another. The sixth was `429`, so the spoof was ignored. The same rotation through the published port, whose peer is the measured gateway, returned six `201` responses, so that peer does trust the header.
- Two browser tabs created room `6CVJKG`, the guest waited, the host approved, and the game started. The host played one comment. The guest tab did not show that comment text. Reloading the host restored the same seat and the remaining hand. The settings panel opened and the Zümrüt theme set `data-theme` to `emerald`. After `SIGTERM` the container exit code was 0, the room row was still present, and both tabs returned to turn 1.
- Admin login over the lab HTTPS listener returned 200 with `sy_admin` marked `Secure` and `HttpOnly`. The session then returned 200, logout returned 200, and the next session and an unauthenticated overview returned 401.
- The backup was 33203 bytes and began with `PGDMP`. Restore into `son_yorum` was refused. Restore into `son_yorum_restore_drill` reproduced rooms 1, room events 6, command receipts 3, feedback 21, analytics rooms 1, analytics games 1, special stats 2, comment wins 0, tweet stats 1, and schema migrations 3. The production room count stayed 1. The drill database was then dropped.
- Idle container samples, not a load test: app 42.52 MiB and 0.04% CPU, PostgreSQL 76.21 MiB and 0.09% CPU, Nginx 12.55 MiB and 0.01% CPU. The Docker Desktop cgroup showed 1.916 GiB. These numbers do not say that an `e2-micro` is enough.
- Git Bash on this machine turned `ln -s` into a directory copy. `deploy/deploy.sh` now stops if `current` is not a symlink. The lab Nginx mount pointed at `releases/local` directly. An Ubuntu host still has to show that `current` is a symlink.
- Empty analytics arguments are unset before the Vite build. The final image bundle `index-sOP7w9QJ.js` contains `measurementId:void 0` and no `G-` measurement id. The collect URL remains in the client source. No provider dashboard was checked. OBS-002 stays open. Image CSS is `index-BovvM4GC.css` at 41.71 kB. A host `pnpm build` is 160 bytes larger because Tailwind scans `bg-purple-600` in `themes.test.ts`, and the image does not copy test files.
- GHCR, Certbot, Cloudflare, and the Compute Engine VM were not used.

Quality gates on the application tree, before the final analytics `unset` lines: `pnpm format:check`, `pnpm lint`, and `pnpm typecheck` passed. `pnpm test` passed 59 files and 323 tests: engine 51 (7 files), content 7 (1), shared 10 (2), bots 8 (1), web 143 (27), server 104 (21). `pnpm build` passed. Web `index-DgkLiOUY.js` is 602.19 kB (gzip 181.41 kB), `AdminApp-MHMmTwa9.js` is 25.17 kB (gzip 7.39 kB), and `index-h9MA_CCC.css` is 41.87 kB (gzip 9.28 kB). The chunk-size warning remains. Server `dist/index.js` is 345.38 KB. `pnpm audit --prod` reported no known vulnerabilities. Compose config and both Nginx site files passed `nginx -t` in the 1.24 image. After the final Dockerfile edit the image was rebuilt, health returned 200, the release id still matched, and `contentSecurity.test.ts` passed again (6 tests). `pnpm exec prettier --check .` also passed on the final tree.
