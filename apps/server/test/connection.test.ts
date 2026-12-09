import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TestClient,
  closeAll,
  roomWithPlayers,
  startTestServer,
  startedGame,
  sync,
  type TestServer,
} from './harness.js';

let ctx: TestServer;

beforeAll(async () => {
  ctx = await startTestServer();
});

afterAll(async () => {
  await ctx.server.close();
  await ctx.pool.end();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('identity and reconnect', () => {
  it('T18: a reconnecting player gets the same identity and hand, never a duplicate', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second] = clients;
    if (!owner || !second?.session) throw new Error('setup');
    const hand = second.privateState?.hand.map((c) => c.instanceId);
    second.close();
    await owner.until(
      () => owner.room?.members.find((m) => m.id === second.id)?.connected === false,
    );

    const again = await TestClient.connect(ctx.url);
    const ack = await again.resume(second.session.roomCode, second.session.token);
    expect(ack).toMatchObject({ ok: true, playerId: second.id });
    await again.until(() => again.privateState !== null);
    expect(again.privateState?.hand.map((c) => c.instanceId)).toEqual(hand);
    expect(owner.room?.members).toHaveLength(3);

    const twin = await TestClient.connect(ctx.url);
    await twin.resume(second.session.roomCode, second.session.token);
    await twin.until(() => twin.privateState !== null);
    await owner.until(() => owner.room?.members.every((m) => m.connected) === true);
    expect(owner.room?.members).toHaveLength(3);
    closeAll([...clients, again, twin]);
  });

  it('T01/T18: sixteen players each get a unique hand and a dropped player resumes it', async () => {
    const clients = await startedGame(ctx.url, 16);
    const owner = clients[0];
    const seen = new Set<string>();
    expect(owner?.publicState?.players).toHaveLength(16);
    for (const client of clients) {
      const hand = client.privateState?.hand ?? [];
      expect(hand.filter((card) => card.kind === 'comment')).toHaveLength(5);
      expect(hand.filter((card) => card.kind === 'special')).toHaveLength(1);
      for (const card of hand) {
        expect(seen.has(card.instanceId)).toBe(false);
        seen.add(card.instanceId);
      }
      const received = JSON.stringify(client.received);
      for (const other of clients) {
        if (other === client) continue;
        for (const card of other.privateState?.hand ?? []) {
          expect(received).not.toContain(`"${card.instanceId}"`);
        }
      }
    }

    const second = clients[1];
    if (!second?.session || owner === undefined) throw new Error('setup');
    const hand = second.privateState?.hand.map((card) => card.instanceId);
    second.close();
    await owner.until(
      () => owner.room?.members.find((member) => member.id === second.id)?.connected === false,
    );
    const again = await TestClient.connect(ctx.url);
    expect(await again.resume(second.session.roomCode, second.session.token)).toMatchObject({
      ok: true,
      playerId: second.id,
    });
    await again.until(() => again.privateState !== null);
    expect(again.privateState?.hand.map((card) => card.instanceId)).toEqual(hand);
    expect(owner.room?.members).toHaveLength(16);
    closeAll([...clients, again]);
  });

  it('a room code alone does not grant access', async () => {
    const owner = await TestClient.connect(ctx.url);
    const { roomCode } = await owner.create('Sahip');
    const stranger = await TestClient.connect(ctx.url);
    expect(await stranger.resume(roomCode, 'x'.repeat(43))).toMatchObject({
      ok: false,
      errorCode: 'INVALID_TOKEN',
    });
    expect(await stranger.send('game:start', {})).toMatchObject({ errorCode: 'NOT_AUTHENTICATED' });
    closeAll([owner, stranger]);
  });

  it('rate-limits a flooding connection', async () => {
    const client = await TestClient.connect(ctx.url);
    const results = await Promise.all(
      Array.from({ length: 80 }, () => client.send('game:draw', {})),
    );
    expect(results.some((r) => !r.ok && r.errorCode === 'RATE_LIMITED')).toBe(true);
    client.close();
  });

  it('restores host activity on resume and keeps it off other players', async () => {
    const clients = await startedGame(ctx.url, 2);
    const [owner, second] = clients;
    if (!owner?.session || !second?.session) throw new Error('setup');
    const back = await TestClient.connect(ctx.url);
    expect(await back.resume(owner.session.roomCode, owner.session.token)).toMatchObject({
      ok: true,
    });
    await back.until(() => back.events.some((event) => event.type === 'gameStarted'));
    expect(JSON.stringify(back.events)).not.toContain('keyboardText":"');
    const guest = await TestClient.connect(ctx.url);
    expect(await guest.resume(second.session.roomCode, second.session.token)).toMatchObject({
      ok: true,
    });
    await sleep(100);
    expect(guest.events).toEqual([]);
    closeAll([...clients, back, guest]);
  });
});

describe('disconnections', () => {
  it('T19/T31: after the grace period a disconnected turn is skipped and ownership moves on', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second] = clients;
    if (!owner?.session || !second) throw new Error('setup');
    const turnId = owner.publicState?.currentPlayerId;
    const before = owner.publicState?.players.find((player) => player.id === owner.id)?.handCount;
    expect(owner.publicState?.phase).toBe('TURN');
    expect(turnId).toEqual(expect.any(String));
    owner.close();

    await second.until(() => second.room?.ownerId === second.id, 3000);
    await second.until(
      () =>
        second.events.some((event) => event.type === 'autoActed' && event.playerId === owner.id),
      3000,
    );
    expect(second.publicState?.phase).toBe('TURN');
    expect(second.events).toContainEqual({
      type: 'autoActed',
      playerId: owner.id,
      kind: 'turn',
    });
    expect(second.publicState?.players.find((player) => player.id === owner.id)?.handCount).toBe(
      before,
    );
    if (turnId === owner.id) expect(second.publicState?.currentPlayerId).not.toBe(owner.id);
    else expect(second.publicState?.currentPlayerId).toBe(turnId);

    const back = await TestClient.connect(ctx.url);
    await back.resume(owner.session.roomCode, owner.session.token);
    await back.until(() => back.room !== null);
    expect(back.room?.ownerId).toBe(second.id);
    closeAll([...clients, back]);
  });

  it('T31: two players pause instead of skipping the disconnected turn', async () => {
    const clients = await startedGame(ctx.url, 2);
    const [owner, second] = clients;
    if (!owner || !second) throw new Error('setup');
    const before = owner.publicState?.players.find((p) => p.id === second.id)?.handCount ?? 0;
    second.close();
    await owner.until(() => owner.publicState?.disconnectedPlayerIds.includes(second.id) === true);
    await owner.until(() => owner.room?.paused === true);
    await sleep(500);
    expect(owner.publicState?.phase).toBe('TURN');
    expect(owner.events.filter((event) => event.type === 'autoActed')).toEqual([]);
    expect(owner.publicState?.players.find((p) => p.id === second.id)?.handCount).toBe(before);
    closeAll(clients);
  });

  it('pauses when everybody is gone and gives a fresh grace period on return', async () => {
    const clients = await startedGame(ctx.url, 2);
    const [owner, second] = clients;
    if (!owner?.session || !second?.session) throw new Error('setup');
    const version = owner.room?.version ?? 0;
    owner.close();
    second.close();
    await sleep(700);
    const back = await TestClient.connect(ctx.url);
    await back.resume(owner.session.roomCode, owner.session.token);
    await back.until(() => back.room !== null);
    expect(back.room?.version).toBe(version);
    expect(back.room?.paused).toBe(true);
    await sleep(100);
    expect(back.room?.version).toBe(version);
    const other = await TestClient.connect(ctx.url);
    await other.resume(second.session.roomCode, second.session.token);
    await other.until(() => other.room?.paused === false);
    expect(other.publicState?.phase).toBe('TURN');
    closeAll([back, other]);
  });
});

describe('timers', () => {
  it('a normal turn times out into an automatic draw', async () => {
    const local = await startTestServer({}, undefined);
    try {
      const clients = await roomWithPlayers(local.url, 2);
      const [owner, second] = clients;
      if (!owner?.session || !second?.session) throw new Error('setup');
      await owner.must('room:updateSettings', {
        timers: { normalTurnMs: 10_000, reactionMs: null, evaluationMs: null },
      });
      await sync(clients, await owner.must('game:start', {}));
      await owner.until(() => owner.publicState?.deadlineAt !== null);
      const deadline = owner.publicState?.deadlineAt ?? 0;
      const turnId = owner.publicState?.currentPlayerId;
      expect(deadline - (owner.publicState?.awaitStartedAt ?? 0)).toBe(10_000);

      local.clock.offset = 11_000;
      const nudge = await TestClient.connect(local.url);
      await nudge.resume(second.session.roomCode, second.session.token);
      await owner.until(() => owner.publicState?.currentPlayerId !== turnId);
      expect(owner.events).toContainEqual({
        type: 'autoActed',
        playerId: turnId,
        kind: 'turn',
      });
      expect(owner.publicState?.phase).toBe('TURN');
      expect(owner.publicState?.players.find((player) => player.id === turnId)?.handCount).toBe(7);
      closeAll([...clients, nudge]);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });

  it('BUG-002: preserves the remaining timer through repeated full-room pauses', async () => {
    const local = await startTestServer();
    try {
      const clients = await roomWithPlayers(local.url, 2);
      const [owner, second] = clients;
      if (!owner?.session || !second?.session) throw new Error('setup');
      await owner.must('room:updateSettings', {
        timers: { normalTurnMs: 10_000, reactionMs: null, evaluationMs: null },
      });
      await sync(clients, await owner.must('game:start', {}));
      const initialDeadline = owner.publicState?.deadlineAt ?? 0;
      const initialRemaining = initialDeadline - (Date.now() + local.clock.offset);

      owner.close();
      second.close();
      await sleep(50);
      local.clock.offset += 9_000;
      const firstReturn = await TestClient.connect(local.url);
      await firstReturn.resume(owner.session.roomCode, owner.session.token);
      await firstReturn.until(() => firstReturn.room?.paused === true);
      expect(firstReturn.publicState?.phase).toBe('TURN');

      const secondReturn = await TestClient.connect(local.url);
      await secondReturn.resume(second.session.roomCode, second.session.token);
      await secondReturn.until(() => secondReturn.room?.paused === false);
      await secondReturn.until(() => secondReturn.publicState?.deadlineAt !== null);
      const secondRemaining =
        (secondReturn.publicState?.deadlineAt ?? 0) - (Date.now() + local.clock.offset);
      expect(Math.abs(secondRemaining - initialRemaining)).toBeLessThan(400);
      expect(secondReturn.publicState?.phase).toBe('TURN');
      closeAll([firstReturn, secondReturn]);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });
});

describe('durability', () => {
  it('T25: after a restart the same game is restored from the snapshot', async () => {
    const first = await startTestServer();
    const clients = await startedGame(first.url, 3);
    const player = clients.find((client) => client.id === clients[0]?.publicState?.currentPlayerId);
    if (!player?.session) throw new Error('setup');
    await sync(clients, await player.must('game:draw', {}));
    const hand = player.privateState?.hand.map((c) => c.instanceId);
    const version = player.room?.version;
    closeAll(clients);
    await first.server.close();

    const second = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const back = await TestClient.connect(second.url);
      expect(await back.resume(player.session.roomCode, player.session.token)).toMatchObject({
        ok: true,
        playerId: player.id,
        version,
      });
      await back.until(() => back.privateState !== null);
      expect(back.privateState?.hand.map((c) => c.instanceId)).toEqual(hand);
      expect(back.publicState?.phase).toBe('TURN');
      back.close();
    } finally {
      await second.server.close();
      await first.pool.end();
    }
  });

  it('preserves a finite timer across a graceful server restart', async () => {
    const first = await startTestServer();
    const clients = await roomWithPlayers(first.url, 2);
    const [owner, other] = clients;
    if (!owner?.session || !other?.session) throw new Error('setup');
    await owner.must('room:updateSettings', {
      timers: { normalTurnMs: 10_000, reactionMs: null, evaluationMs: null },
    });
    await sync(clients, await owner.must('game:start', {}));
    const before = (owner.publicState?.deadlineAt ?? 0) - (Date.now() + first.clock.offset);
    closeAll(clients);
    await first.server.close();
    first.clock.offset += 20_000;

    const second = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const back = await TestClient.connect(second.url);
      await back.resume(owner.session.roomCode, owner.session.token);
      await back.until(() => back.room?.paused === true);
      const partner = await TestClient.connect(second.url);
      await partner.resume(other.session.roomCode, other.session.token);
      await partner.until(() => partner.room?.paused === false);
      const after = (partner.publicState?.deadlineAt ?? 0) - (Date.now() + second.clock.offset);
      expect(Math.abs(after - before)).toBeLessThan(400);
      expect(partner.publicState?.phase).toBe('TURN');
      closeAll([back, partner]);
    } finally {
      await second.server.close();
      await second.pool.end();
    }
  });

  it('deletes rooms nobody has been connected to for longer than the TTL', async () => {
    const local = await startTestServer({ roomTtlMs: 200 });
    try {
      const owner = await TestClient.connect(local.url);
      const { roomCode, token } = await owner.create('Geçici');
      owner.close();
      await sleep(400);
      expect(await local.server.manager.sweep()).toBeGreaterThanOrEqual(1);
      const back = await TestClient.connect(local.url);
      expect(await back.resume(roomCode, token)).toMatchObject({ errorCode: 'ROOM_NOT_FOUND' });
      back.close();
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });
});
