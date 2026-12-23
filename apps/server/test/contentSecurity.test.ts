import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

function read(path: string): string {
  return readFileSync(resolve(root, path), 'utf8');
}

describe('production delivery contract', () => {
  it('hashes the theme boot script into the CSP', () => {
    const html = read('apps/web/index.html');
    const body = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
    expect(body).toBeDefined();
    const digest = createHash('sha256')
      .update(body ?? '')
      .digest('base64');
    const headers = read('deploy/nginx/snippets/son-yorum-security-headers.conf');
    expect(headers).toContain(`'sha256-${digest}'`);
    expect(headers).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(headers).toContain("style-src-attr 'unsafe-inline'");
    expect(headers).toContain('X-Content-Type-Options');
    expect(headers).toContain('Referrer-Policy');
    expect(headers).toContain('X-Frame-Options');
    expect(headers).toContain('Permissions-Policy');
  });

  it('allows only the official Google tag hosts for analytics', () => {
    const headers = read('deploy/nginx/snippets/son-yorum-security-headers.conf');
    const directive = (name: string): string[] =>
      (new RegExp(`${name} ([^;"]*)`).exec(headers)?.[1] ?? '').trim().split(/\s+/);
    expect(directive('script-src')).toContain('https://www.googletagmanager.com');
    expect(directive('connect-src')).toEqual([
      "'self'",
      'https://*.google-analytics.com',
      'https://*.analytics.google.com',
      'https://www.googletagmanager.com',
    ]);
    expect(directive('img-src')).toEqual([
      "'self'",
      'data:',
      'https://*.google-analytics.com',
      'https://*.googletagmanager.com',
    ]);
    expect(headers).not.toContain('cloudflareinsights.com');
    expect(headers).not.toMatch(/doubleclick|googleadservices/);
  });

  it('keeps HSTS out of the default include and inside every nested location', () => {
    const optional = read('deploy/nginx/snippets/son-yorum-optional-hsts.conf');
    const hsts = read('deploy/nginx/snippets/son-yorum-hsts.conf');
    const locations = read('deploy/nginx/snippets/son-yorum-locations.conf');
    expect(optional).not.toContain('Strict-Transport-Security');
    expect(hsts).toContain('Strict-Transport-Security');
    expect(locations).toContain('son-yorum-security-headers.conf');
    expect(locations).toContain('son-yorum-optional-hsts.conf');
    expect(locations).toContain('location /socket.io/');
    expect(locations).toContain('location ^~ /admin/api/');
    expect(locations).toContain('location = /health');
    expect(locations).toContain('location = /feedback');
    expect(locations).toContain('Cache-Control "no-store"');
    expect(locations).toContain('Cache-Control "public, max-age=31536000, immutable"');
  });

  it('overwrites forwarded headers and locks the public host to Cloudflare ranges', () => {
    const proxy = read('deploy/nginx/snippets/son-yorum-proxy.conf');
    const https = read('deploy/nginx/sonyorum.https.conf');
    const bootstrap = read('deploy/nginx/sonyorum.bootstrap.conf');
    const realip = read('deploy/nginx/snippets/son-yorum-cloudflare-realip.conf');
    expect(proxy).toContain('proxy_set_header X-Forwarded-For $remote_addr;');
    expect(proxy).not.toContain('$proxy_add_x_forwarded_for');
    expect(https).toContain('son-yorum-cloudflare-realip.conf');
    expect(https).toContain('son-yorum-cloudflare-geo.conf');
    expect(https).toContain('return 403;');
    expect(https).toContain('server 127.0.0.1:3001;');
    expect(bootstrap).not.toContain('ssl_certificate');
    expect(realip).toContain('real_ip_header CF-Connecting-IP;');
    expect(realip).toContain('set_real_ip_from 104.16.0.0/13;');
  });

  it('publishes one loopback application port and no database port', () => {
    const compose = read('docker-compose.production.yml');
    expect(compose).toContain('127.0.0.1:${APP_PORT:-3001}:3001');
    expect(compose).not.toContain('5432:5432');
    expect(compose).not.toMatch(/^\s*build:/m);
    expect(compose).not.toMatch(/replicas:/);
    expect(compose).not.toMatch(/image:\s*\S+:latest/);
  });

  it('does not accept server secrets as Docker build arguments', () => {
    const docker = read('Dockerfile');
    for (const name of ['DATABASE_URL', 'ADMIN_TOKEN', 'POSTGRES_PASSWORD', 'TRUSTED_PROXIES']) {
      expect(docker).not.toContain(`ARG ${name}`);
    }
    expect(docker).toContain('ARG VITE_GA_MEASUREMENT_ID=');
    expect(docker).toContain('ARG VITE_CF_BEACON=');
    expect(docker).not.toContain('ARG VITE_CF_WEB_ANALYTICS_TOKEN');
    expect(docker).toContain('USER node');
    expect(docker).toContain('tini');
  });

  it('keeps websocket first and polling available', () => {
    const context = read('apps/web/src/game/GameContext.tsx');
    expect(context).toContain("transports: ['websocket', 'polling']");
  });
});
