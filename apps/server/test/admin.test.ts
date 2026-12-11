import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AnalyticsFilter } from '../src/analytics/report.js';
import { RoomStore } from '../src/persistence/store.js';
import { createRoom } from '../src/rooms/logic.js';
import { startTestServer, TestClient, type TestServer } from './harness.js';

const TOKEN = 'integration-admin-token-0123456789abcdef';
const NICK = 'GizliYoneticiNick';
const CODE = 'QQQQQQ';
const NOVEMBER: AnalyticsFilter = {
  from: new Date('2099-11-01T00:00:00.000Z'),
  to: new Date('2099-12-01T00:00:00.000Z'),
  mode: 'all',
};

let ctx: TestServer;
let cookie = '';

function cookies(res: Response): string {
  const headers = res.headers as { getSetCookie?: () => string[] };
  return (headers.getSetCookie?.() ?? [])
    .map((line) => line.split(';')[0] ?? '')
    .filter((line) => line.length > 0)
    .join('; ');
}

async function authed(path: string): Promise<Response> {
  return fetch(`${ctx.url}${path}`, { headers: { cookie } });
}

beforeAll(async () => {
  ctx = await startTestServer({ adminToken: TOKEN });
  const store = new RoomStore(ctx.pool, ctx.server.analytics);
  await store.insert(
    createRoom({
      id: randomUUID(),
      code: CODE,
      ownerId: randomUUID(),
      nickname: NICK,
      tokenHash: 'HASH-NOT-A-TOKEN',
      now: Date.parse('2099-11-15T00:00:00.000Z'),
    }),
  );
  await ctx.pool.query(
    `INSERT INTO feedback (id, category, email, message, created_at) VALUES
       ($1, 'bug', 'ada@example.com', 'birinci mesaj', '2096-06-02T00:00:00.000Z'),
       ($2, 'bug', NULL, 'ikinci mesaj', '2096-06-03T00:00:00.000Z'),
       ($3, 'card', 'ada@example.com', 'kart mesajı', '2096-06-04T00:00:00.000Z')`,
    [randomUUID(), randomUUID(), randomUUID()],
  );
  const gate = await fetch(`${ctx.url}/admin/api/csrf`);
  const issued = (await gate.json()) as { csrfToken: string };
  const logged = await fetch(`${ctx.url}/admin/api/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: cookies(gate),
      'x-csrf-token': issued.csrfToken,
    },
    body: JSON.stringify({ token: TOKEN }),
  });
  cookie = cookies(logged);
  await logged.json();
});

afterAll(async () => {
  await ctx.server.close();
  await ctx.pool.end();
});

describe('admin reports', () => {
  it('matches the database room report and keeps private fields out', async () => {
    const report = await ctx.server.analytics.roomReport(NOVEMBER);
    const games = await ctx.server.analytics.gameReport(NOVEMBER);
    const res = await authed('/admin/api/rooms?from=2099-11-01&to=2099-12-01&mode=all');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as {
      roomsCreated: number;
      neverStartedRooms: number;
      primaryRoomSize: { rooms: number };
      allCreatedRoomSize: { rooms: number };
      funnel: {
        roomConversionRate: number | null;
        createdToStarted: number | null;
        pendingLobbies: number;
        closedWithoutStarting: number;
        completedToRematch: number | null;
      };
    };
    expect(body.roomsCreated).toBe(report.roomsCreated);
    expect(body.funnel.roomConversionRate).toBe(report.funnel.roomConversionRate);
    expect(body.funnel.createdToStarted).toBe(report.funnel.createdToStarted);
    expect(body.funnel.pendingLobbies).toBe(report.funnel.pendingLobbies);
    expect(body.funnel.closedWithoutStarting).toBe(report.funnel.closedWithoutStarting);
    expect(body.funnel.completedToRematch).toBe(report.funnel.completedToRematch);
    expect(body.primaryRoomSize.rooms).toBe(report.startedMultiplayerRoomSize.rooms);
    expect(body.allCreatedRoomSize.rooms).toBe(report.multiplayerRoomSize.rooms);
    expect(body.neverStartedRooms).toBe(
      report.multiplayerRoomSize.rooms - report.startedMultiplayerRoomSize.rooms,
    );
    expect(body.roomsCreated).toBeGreaterThan(0);
    expect(games.rematchRate).toBeNull();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(NICK);
    expect(serialized).not.toContain(CODE);
    expect(serialized).not.toContain('HASH-NOT-A-TOKEN');
  });

  it('returns null rates for an empty window and honors the mode filter', async () => {
    const empty = await authed('/admin/api/games?from=2097-05-01&to=2097-06-01&mode=all');
    const games = (await empty.json()) as {
      started: number;
      rematchRate: number | null;
      completionRate: number | null;
      abandonmentRate: number | null;
      durationIncludesPausedTime: boolean;
    };
    expect(games.started).toBe(0);
    expect(games.rematchRate).toBeNull();
    expect(games.completionRate).toBeNull();
    expect(games.abandonmentRate).toBeNull();
    expect(games.durationIncludesPausedTime).toBe(true);
    const solo = await ctx.server.analytics.roomReport({ ...NOVEMBER, mode: 'single' });
    const filtered = await authed('/admin/api/rooms?from=2099-11-01&to=2099-12-01&mode=single');
    const body = (await filtered.json()) as { roomsCreated: number };
    expect(body.roomsCreated).toBe(solo.roomsCreated);
    const invalid = await authed('/admin/api/rooms?mode=nope');
    expect(invalid.status).toBe(400);
  });

  it('pages feedback without offering it to the public route', async () => {
    const page = await authed(
      '/admin/api/feedback?from=2096-06-01&to=2096-07-01&category=bug&limit=1&offset=0',
    );
    const body = (await page.json()) as {
      total: number;
      items: { message: string; email: string | null }[];
    };
    expect(body.total).toBe(2);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.message).toBe('ikinci mesaj');
    expect(['ada@example.com', null]).toContain(body.items[0]?.email);
    const next = await authed(
      '/admin/api/feedback?from=2096-06-01&to=2096-07-01&category=bug&limit=1&offset=1',
    );
    const second = (await next.json()) as { items: { message: string }[] };
    expect(second.items[0]?.message).toBe('birinci mesaj');
    const secret = JSON.stringify(body);
    expect(secret).not.toContain(NICK);
    const publicRoute = await fetch(`${ctx.url}/feedback`);
    expect(publicRoute.status).toBe(404);
  });

  it('labels live process metrics and leaves external totals uncombined', async () => {
    const system = (await (await authed('/admin/api/system')).json()) as {
      resetsOnRestart: boolean;
      followsDateFilter: boolean;
      processCpuIsHostCpu: boolean;
      serviceAvailabilityPercent: null;
      hostCpuPercent: null;
      latency: { p50Ms: number | null; p95Ms: number | null; p99Ms: number | null };
    };
    expect(system.resetsOnRestart).toBe(true);
    expect(system.followsDateFilter).toBe(false);
    expect(system.processCpuIsHostCpu).toBe(false);
    expect(system.serviceAvailabilityPercent).toBeNull();
    expect(system.hostCpuPercent).toBeNull();
    expect(system.latency).toMatchObject({ p50Ms: null, p95Ms: null, p99Ms: null });
    const overview = (await (
      await authed('/admin/api/overview?from=2097-05-01&to=2097-06-01')
    ).json()) as {
      external: { combinedVisitorTotal: null };
      live: { followsDateFilter: boolean };
      games: { started: number };
    };
    expect(overview.external.combinedVisitorTotal).toBeNull();
    expect(overview.live.followsDateFilter).toBe(false);
    expect(overview.games.started).toBe(0);
    const cards = (await (
      await authed('/admin/api/cards?from=2097-05-01&to=2097-06-01')
    ).json()) as {
      commentSubmissionRanking: null;
      tweetReplacementRanking: null;
      specials: { effectId: string }[];
    };
    expect(cards.commentSubmissionRanking).toBeNull();
    expect(cards.tweetReplacementRanking).toBeNull();
    expect(new Set(cards.specials.map((row) => row.effectId)).size).toBe(17);
  });

  it('rejects a room host session', async () => {
    const player = await TestClient.connect(ctx.url);
    const session = await player.create('OdaSahibiNick');
    const gate = await fetch(`${ctx.url}/admin/api/csrf`);
    const issued = (await gate.json()) as { csrfToken: string };
    const asAdmin = await fetch(`${ctx.url}/admin/api/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookies(gate),
        'x-csrf-token': issued.csrfToken,
      },
      body: JSON.stringify({ token: session.token }),
    });
    expect(asAdmin.status).toBe(401);
    const withCookie = await fetch(`${ctx.url}/admin/api/rooms`, {
      headers: { cookie: `sy_admin=${session.token}` },
    });
    expect(withCookie.status).toBe(401);
    const leaked = JSON.stringify(await withCookie.json());
    expect(leaked).not.toContain(session.token);
    expect(leaked).not.toContain(session.roomCode);
    expect(leaked).not.toContain('OdaSahibiNick');
    player.close();
  });
});
