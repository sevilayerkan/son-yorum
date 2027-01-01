import type { AddressInfo } from 'node:net';
import type { ContentCatalog } from '@son-yorum/engine';
import { afterAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createAppServer } from '../app.js';
import type { AnalyticsStore } from '../analytics/store.js';
import { KeyedRateLimiter } from '../security/rateLimit.js';
import { adminRuntime } from './http.js';
import { AdminSessions } from './session.js';

const TOKEN = 'admin-token-0123456789abcdef0123456789';
const catalog = { tweets: [], comments: [], specials: [] } as ContentCatalog;

function listen(server: Server): Promise<string> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve(`http://127.0.0.1:${String(port)}`);
    });
  });
}

function close(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function cookieHeader(res: Response): string {
  const headers = res.headers as { getSetCookie?: () => string[] };
  return (headers.getSetCookie?.() ?? [])
    .map((line) => line.split(';')[0] ?? '')
    .filter((line) => line.length > 0)
    .join('; ');
}

function runtime(input: {
  token: string | null;
  now: () => number;
  capacity?: number;
  sessions?: AdminSessions;
}) {
  const sessions = input.sessions ?? new AdminSessions(input.now);
  const limiter = new KeyedRateLimiter(input.capacity ?? 20, 20 / 60, input.now);
  return adminRuntime({
    token: input.token,
    secureCookie: false,
    now: input.now,
    allowLogin: (ip) => limiter.take(ip),
    sessions,
    trustedProxies: [],
    analytics: {} as unknown as AnalyticsStore,
    catalogs: [catalog],
    snapshot: () => {
      throw new Error('snapshot');
    },
    listFeedback: () => Promise.resolve({ total: 0, items: [] }),
  });
}

async function csrf(base: string): Promise<{ token: string; cookie: string }> {
  const res = await fetch(`${base}/admin/api/csrf`);
  const body = (await res.json()) as { csrfToken: string };
  return { token: body.csrfToken, cookie: cookieHeader(res) };
}

async function login(base: string, token: string, issued = csrf(base)): Promise<Response> {
  const gate = await issued;
  return fetch(`${base}/admin/api/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: gate.cookie,
      'x-csrf-token': gate.token,
    },
    body: JSON.stringify({ token }),
  });
}

describe('admin http auth', () => {
  const disabled = createAppServer({ admin: runtime({ token: null, now: () => 0 }) });
  let disabledUrl = '';
  let now = 1_700_000_000_000;
  const sessions = new AdminSessions(() => now);
  const enabled = createAppServer({
    admin: runtime({ token: TOKEN, now: () => now, capacity: 40, sessions }),
  });
  let base = '';

  afterAll(async () => {
    await close(disabled);
    await close(enabled);
  });

  it('hides every admin route when no token is configured', async () => {
    disabledUrl = await listen(disabled);
    const session = await fetch(`${disabledUrl}/admin/api/session`);
    const loginRes = await fetch(`${disabledUrl}/admin/api/login`, { method: 'POST' });
    expect(session.status).toBe(404);
    expect(loginRes.status).toBe(404);
    expect(session.headers.get('cache-control')).toBe('no-store');
    expect(await session.json()).toEqual({ error: 'not_found' });
  });

  it('rejects a missing or mismatched csrf token and a wrong password', async () => {
    base = await listen(enabled);
    const missing = await fetch(`${base}/admin/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: TOKEN }),
    });
    expect(missing.status).toBe(403);
    const issued = await csrf(base);
    const mismatched = await fetch(`${base}/admin/api/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: issued.cookie,
        'x-csrf-token': 'different-csrf-token-value',
      },
      body: JSON.stringify({ token: TOKEN }),
    });
    expect(mismatched.status).toBe(403);
    const wrong = await login(base, 'wrong-token-0123456789abcdef0123456789');
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('set-cookie') ?? '').not.toContain('sy_admin=');
    expect(await wrong.json()).toEqual({ error: 'unauthorized' });
  });

  it('starts a session, expires it, and logs out only with the session csrf', async () => {
    const ok = await login(base, TOKEN);
    expect(ok.status).toBe(200);
    const signed = cookieHeader(ok);
    const body = (await ok.json()) as { csrfToken: string; expiresAt: number };
    expect(signed).toContain('sy_admin=');
    expect(ok.headers.get('set-cookie')).toContain('HttpOnly');
    expect(ok.headers.get('set-cookie')).toContain('SameSite=Strict');
    const session = await fetch(`${base}/admin/api/session`, { headers: { cookie: signed } });
    expect(session.status).toBe(200);
    const bare = await fetch(`${base}/admin/api/overview`);
    expect(bare.status).toBe(401);
    expect(await bare.json()).toEqual({ error: 'unauthorized' });
    const noCsrf = await fetch(`${base}/admin/api/logout`, {
      method: 'POST',
      headers: { cookie: signed },
    });
    expect(noCsrf.status).toBe(403);
    now += 2 * 60 * 60 * 1000 + 1;
    const expired = await fetch(`${base}/admin/api/session`, { headers: { cookie: signed } });
    expect(expired.status).toBe(401);
    now -= 2 * 60 * 60 * 1000 + 1;
    const again = await login(base, TOKEN);
    const nextCookie = cookieHeader(again);
    const next = (await again.json()) as { csrfToken: string };
    const loggedOut = await fetch(`${base}/admin/api/logout`, {
      method: 'POST',
      headers: { cookie: nextCookie, 'x-csrf-token': next.csrfToken },
    });
    expect(loggedOut.status).toBe(200);
    const after = await fetch(`${base}/admin/api/session`, { headers: { cookie: nextCookie } });
    expect(after.status).toBe(401);
    expect(body.expiresAt).toBeGreaterThan(now);
  });

  it('does not accept a room reconnect token as an admin session', async () => {
    const roomToken = 'room-reconnect-token-0123456789abcd';
    const asPassword = await login(base, roomToken);
    expect(asPassword.status).toBe(401);
    const asCookie = await fetch(`${base}/admin/api/rooms`, {
      headers: { cookie: `sy_admin=${roomToken}` },
    });
    expect(asCookie.status).toBe(401);
    expect(JSON.stringify(await asCookie.json())).not.toContain(roomToken);
  });
});

describe('admin login rate limit', () => {
  const limited = createAppServer({
    admin: runtime({ token: TOKEN, now: () => 5_000, capacity: 2 }),
  });
  let base = '';

  afterAll(async () => {
    await close(limited);
  });

  it('stops login after the burst', async () => {
    base = await listen(limited);
    expect((await login(base, 'wrong-token-0123456789abcdef0123456789')).status).toBe(401);
    expect((await login(base, 'wrong-token-0123456789abcdef0123456789')).status).toBe(401);
    expect((await login(base, TOKEN)).status).toBe(429);
  });
});
