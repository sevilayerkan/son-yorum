import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import type { ContentCatalog } from '@son-yorum/engine';
import type { OperationalSnapshot } from '../analytics/operational.js';
import type { AnalyticsStore } from '../analytics/store.js';
import type { FeedbackListItem } from '../persistence/feedback.js';
import { resolveClientIp } from '../security/clientIp.js';
import { fillActivityDays, parseAnalyticsQuery, parseFeedbackQuery } from './query.js';
import { sameSecret } from './secrets.js';
import { AdminSessions } from './session.js';
import {
  cardBody,
  commentText,
  gameBody,
  overviewBody,
  roomBody,
  systemBody,
  tweetText,
} from './view.js';

const COOKIE = 'sy_admin';
const CSRF_COOKIE = 'sy_csrf';
const loginSchema = z.strictObject({ token: z.string().min(1).max(500) });

export interface AdminRuntime {
  enabled: boolean;
  secureCookie: boolean;
  now: () => number;
  tokenHashEquals: (provided: string) => boolean;
  allowLogin: (ip: string) => boolean;
  sessions: AdminSessions;
  trustedProxies: readonly string[];
  analytics: AnalyticsStore;
  comments: ReadonlyMap<string, string>;
  tweets: ReadonlyMap<string, string>;
  snapshot: () => OperationalSnapshot;
  listFeedback: (
    query: NonNullable<ReturnType<typeof parseFeedbackQuery>>,
  ) => Promise<{ total: number; items: FeedbackListItem[] }>;
}

export function adminRuntime(input: {
  token: string | null;
  secureCookie: boolean;
  now: () => number;
  allowLogin: (ip: string) => boolean;
  sessions: AdminSessions;
  trustedProxies: readonly string[];
  analytics: AnalyticsStore;
  /** Every deck, so a played card shows its text in any language. */
  catalogs: readonly ContentCatalog[];
  snapshot: () => OperationalSnapshot;
  listFeedback: AdminRuntime['listFeedback'];
}): AdminRuntime {
  const token = input.token;
  return {
    enabled: token !== null,
    secureCookie: input.secureCookie,
    now: input.now,
    tokenHashEquals: (provided) => token !== null && sameSecret(provided, token),
    allowLogin: input.allowLogin,
    sessions: input.sessions,
    trustedProxies: input.trustedProxies,
    analytics: input.analytics,
    comments: new Map(input.catalogs.flatMap((catalog) => [...commentText(catalog)])),
    tweets: new Map(input.catalogs.flatMap((catalog) => [...tweetText(catalog)])),
    snapshot: input.snapshot,
    listFeedback: input.listFeedback,
  };
}

export async function handleAdmin(
  req: IncomingMessage,
  res: ServerResponse,
  runtime: AdminRuntime | undefined,
): Promise<void> {
  if (runtime === undefined || !runtime.enabled) {
    send(res, 404, { error: 'not_found' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  try {
    if (path === '/admin/api/csrf' && req.method === 'GET') {
      const issued = runtime.sessions.issueCsrf();
      setCookies(res, runtime, [
        cookie(
          CSRF_COOKIE,
          issued.token,
          runtime,
          Math.floor((issued.expiresAt - runtime.now()) / 1000),
        ),
      ]);
      send(res, 200, { csrfToken: issued.token });
      return;
    }
    if (path === '/admin/api/login' && req.method === 'POST') {
      await login(req, res, runtime);
      return;
    }
    if (path === '/admin/api/logout' && req.method === 'POST') {
      logout(req, res, runtime);
      return;
    }
    const session = sessionOf(req, runtime);
    if (session === null) {
      send(res, 401, { error: 'unauthorized' });
      return;
    }
    if (path === '/admin/api/session' && req.method === 'GET') {
      send(res, 200, {
        authenticated: true,
        expiresAt: session.expiresAt,
        csrfToken: session.csrf,
      });
      return;
    }
    if (req.method !== 'GET') {
      send(res, 404, { error: 'not_found' });
      return;
    }
    if (path === '/admin/api/system') {
      send(res, 200, systemBody(runtime.snapshot()));
      return;
    }
    if (path === '/admin/api/feedback') {
      const query = parseFeedbackQuery(url.searchParams);
      if (query === null) {
        send(res, 400, { error: 'invalid_filter' });
        return;
      }
      const page = await runtime.listFeedback(query);
      send(res, 200, { reportingTimezone: 'UTC', ...page });
      return;
    }
    const filter = parseAnalyticsQuery(url.searchParams);
    if (filter === null) {
      send(res, 400, { error: 'invalid_filter' });
      return;
    }
    if (path === '/admin/api/overview') {
      const [games, activity] = await Promise.all([
        runtime.analytics.gameReport(filter),
        runtime.analytics.gameActivity(filter),
      ]);
      const snapshot = runtime.snapshot();
      send(
        res,
        200,
        overviewBody(games, fillActivityDays(activity, filter.from, filter.to), {
          connectedHumanPlayers: snapshot.connectedHumanPlayers,
          activeRooms: snapshot.activeRooms,
          pausedRooms: snapshot.pausedRooms,
          waitingLobbies: snapshot.waitingLobbies,
        }),
      );
      return;
    }
    if (path === '/admin/api/rooms') {
      send(res, 200, roomBody(await runtime.analytics.roomReport(filter)));
      return;
    }
    if (path === '/admin/api/games') {
      send(res, 200, gameBody(await runtime.analytics.gameReport(filter)));
      return;
    }
    if (path === '/admin/api/cards') {
      const [report, tweets] = await Promise.all([
        runtime.analytics.cardReport(filter),
        runtime.analytics.presentedTweets(filter),
      ]);
      send(res, 200, cardBody(report, tweets, runtime.comments, runtime.tweets));
      return;
    }
    send(res, 404, { error: 'not_found' });
  } catch {
    send(res, 500, { error: 'unavailable' });
  }
}

async function login(
  req: IncomingMessage,
  res: ServerResponse,
  runtime: AdminRuntime,
): Promise<void> {
  const ip = resolveClientIp(
    req.socket.remoteAddress,
    req.headers['x-forwarded-for'],
    runtime.trustedProxies,
  );
  if (!runtime.allowLogin(ip)) {
    send(res, 429, { error: 'rate_limited' });
    return;
  }
  const header = headerValue(req.headers['x-csrf-token']);
  const csrfCookie = readCookie(req.headers.cookie, CSRF_COOKIE);
  if (
    header === null ||
    csrfCookie === null ||
    !sameSecret(header, csrfCookie) ||
    !runtime.sessions.csrfValid(header)
  ) {
    send(res, 403, { error: 'csrf' });
    return;
  }
  const body = await readJson(req);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success || !runtime.tokenHashEquals(parsed.data.token)) {
    send(res, 401, { error: 'unauthorized' });
    return;
  }
  runtime.sessions.consumeCsrf(header);
  const opened = runtime.sessions.open();
  if (opened === null) {
    send(res, 429, { error: 'rate_limited' });
    return;
  }
  setCookies(res, runtime, [
    cookie(COOKIE, opened.id, runtime, 2 * 60 * 60),
    cookie(CSRF_COOKIE, '', runtime, 0),
  ]);
  send(res, 200, { authenticated: true, expiresAt: opened.expiresAt, csrfToken: opened.csrf });
}

function logout(req: IncomingMessage, res: ServerResponse, runtime: AdminRuntime): void {
  const id = readCookie(req.headers.cookie, COOKIE);
  const session = id === null ? null : runtime.sessions.read(id);
  const header = headerValue(req.headers['x-csrf-token']);
  if (session === null || header === null || !sameSecret(header, session.csrf)) {
    send(res, 403, { error: 'csrf' });
    return;
  }
  if (id !== null) runtime.sessions.close(id);
  setCookies(res, runtime, [cookie(COOKIE, '', runtime, 0)]);
  send(res, 200, { authenticated: false });
}

function sessionOf(
  req: IncomingMessage,
  runtime: AdminRuntime,
): { csrf: string; expiresAt: number } | null {
  const id = readCookie(req.headers.cookie, COOKIE);
  if (id === null) return null;
  return runtime.sessions.read(id);
}

function cookie(name: string, value: string, runtime: AdminRuntime, maxAge: number): string {
  const secure = runtime.secureCookie ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=${String(maxAge)}${secure}`;
}

function setCookies(res: ServerResponse, _runtime: AdminRuntime, cookies: string[]): void {
  res.setHeader('set-cookie', cookies);
}

function readCookie(header: string | undefined, name: string): string | null {
  if (header === undefined) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function headerValue(value: string | string[] | undefined): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 200) return null;
  return value;
}

function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 8 * 1024) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown);
      } catch {
        resolve(null);
      }
    });
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}
