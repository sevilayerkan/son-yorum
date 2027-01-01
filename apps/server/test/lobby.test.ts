import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TestClient,
  closeAll,
  roomWithPlayers,
  startTestServer,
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

describe('room lobby', () => {
  it('creates a room with a 6 character code and the creator as owner', async () => {
    const owner = await TestClient.connect(ctx.url);
    const session = await owner.create('  Ayşe  ');
    expect(session.roomCode).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    expect(session.token.length).toBeGreaterThanOrEqual(40);
    expect(owner.room).toMatchObject({ status: 'lobby', ownerId: session.playerId, paused: false });
    expect(owner.room?.members).toEqual([
      expect.objectContaining({ nickname: 'Ayşe', role: 'player', connected: true }),
    ]);
    expect(JSON.stringify(owner.received)).not.toContain(session.token);
    owner.close();
  });

  it('every join needs the owner’s approval, also in the lobby', async () => {
    const owner = await TestClient.connect(ctx.url);
    const { roomCode } = await owner.create('Sahip');
    const guest = await TestClient.connect(ctx.url);
    const ack = await guest.join(roomCode.toLowerCase(), 'Misafir');
    expect(ack).toMatchObject({ ok: true, role: 'pending' });
    await owner.until(() => owner.room?.members.some((m) => m.role === 'pending') === true);

    expect(await guest.send('game:draw', {})).toMatchObject({
      ok: false,
      errorCode: 'NOT_A_PLAYER',
    });
    expect(await guest.send('room:approve', { playerId: guest.id })).toMatchObject({
      ok: false,
      errorCode: 'NOT_A_PLAYER',
    });

    await owner.must('room:approve', { playerId: guest.id });
    await guest.until(() => guest.room?.members.find((m) => m.id === guest.id)?.role === 'player');
    closeAll([owner, guest]);
  });

  it('a rejected player is told and removed', async () => {
    const owner = await TestClient.connect(ctx.url);
    const { roomCode } = await owner.create('Sahip');
    const guest = await TestClient.connect(ctx.url);
    await guest.join(roomCode, 'Misafir');
    await owner.until(() => owner.room?.members.length === 2);
    await owner.must('room:reject', { playerId: guest.id });
    await guest.until(() => guest.closedReason === 'rejected');
    expect(owner.room?.members).toHaveLength(1);
    expect(await guest.send('room:leave', {})).toMatchObject({ errorCode: 'NOT_AUTHENTICATED' });
    closeAll([owner, guest]);
  });

  it('rejects taken nicknames regardless of case, bad nicknames and unknown rooms', async () => {
    const owner = await TestClient.connect(ctx.url);
    const { roomCode } = await owner.create('Ali');
    const guest = await TestClient.connect(ctx.url);
    expect(await guest.join(roomCode, 'ali')).toMatchObject({ errorCode: 'NICKNAME_TAKEN' });
    expect(await guest.join(roomCode, 'A')).toMatchObject({ errorCode: 'INVALID_PAYLOAD' });
    expect(await guest.join(roomCode, 'x'.repeat(17))).toMatchObject({
      errorCode: 'INVALID_PAYLOAD',
    });
    expect(await guest.join('ZZZZZZ', 'Veli')).toMatchObject({ errorCode: 'ROOM_NOT_FOUND' });
    expect(await guest.join('OOOOOO', 'Veli')).toMatchObject({ errorCode: 'INVALID_PAYLOAD' });
    closeAll([owner, guest]);
  });

  it('T03: only the owner may start, approve or change settings', async () => {
    const [owner, other] = await roomWithPlayers(ctx.url, 2);
    if (!owner || !other) throw new Error('setup');
    expect(await other.send('game:start', {})).toMatchObject({ errorCode: 'NOT_OWNER' });
    const timers = { normalTurnMs: 30_000, reactionMs: null, evaluationMs: null };
    expect(await other.send('room:updateSettings', { timers })).toMatchObject({
      errorCode: 'NOT_OWNER',
    });
    await owner.must('room:updateSettings', { timers });
    expect(owner.room?.settings.timers.normalTurnMs).toBe(30_000);
    expect(
      await owner.send('room:updateSettings', { timers: { ...timers, normalTurnMs: 1000 } }),
    ).toMatchObject({ errorCode: 'INVALID_PAYLOAD' });
    closeAll([owner, other]);
  });

  it('lets only the owner set the starting comments, applies them and keeps them on other saves', async () => {
    const clients = await roomWithPlayers(ctx.url, 2);
    const [owner, other] = clients;
    if (!owner || !other) throw new Error('setup');
    const timers = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
    expect(owner.room?.settings.startingComments).toBe(5);
    expect(await other.send('room:updateSettings', { timers, startingComments: 3 })).toMatchObject({
      errorCode: 'NOT_OWNER',
    });
    expect(await owner.send('room:updateSettings', { timers, startingComments: 9 })).toMatchObject({
      errorCode: 'INVALID_PAYLOAD',
    });
    await sync(clients, await owner.must('room:updateSettings', { timers, startingComments: 8 }));
    expect(other.room?.settings.startingComments).toBe(8);
    await sync(clients, await owner.must('room:updateSettings', { timers }));
    expect(other.room?.settings.startingComments).toBe(8);
    await sync(clients, await owner.must('game:start', {}));
    for (const client of clients) {
      await client.until(() => client.privateState !== null);
      expect(client.privateState?.hand.filter((card) => card.kind === 'comment')).toHaveLength(8);
      expect(client.privateState?.hand.filter((card) => card.kind === 'special')).toHaveLength(1);
    }
    expect(await owner.send('room:updateSettings', { timers, startingComments: 3 })).toMatchObject({
      errorCode: 'NOT_IN_LOBBY',
    });
    closeAll(clients);
  });

  it('T02: a game needs at least two players', async () => {
    const owner = await TestClient.connect(ctx.url);
    await owner.create('Yalnız');
    expect(await owner.send('game:start', {})).toMatchObject({ errorCode: 'NOT_ENOUGH_PLAYERS' });
    owner.close();
  });

  it('T02: the room holds at most 16 players', async () => {
    const clients = await roomWithPlayers(ctx.url, 16);
    const extra = await TestClient.connect(ctx.url);
    const code = clients[0]?.session?.roomCode ?? '';
    expect(await extra.join(code, 'Onyedinci')).toMatchObject({ errorCode: 'ROOM_FULL' });
    closeAll([...clients, extra]);
  });

  it('when the owner leaves the lobby the earliest player takes over', async () => {
    const [owner, second, third] = await roomWithPlayers(ctx.url, 3);
    if (!owner || !second || !third) throw new Error('setup');
    expect(await owner.send('room:leave', {})).toMatchObject({ ok: true });
    await second.until(() => second.room?.ownerId === second.id);
    expect(second.room?.members.map((m) => m.id)).toEqual([second.id, third.id]);
    await owner.until(() => owner.closedReason === 'removed');
    closeAll([owner, second, third]);
  });

  it('rejects malformed envelopes and unauthenticated commands', async () => {
    const client = await TestClient.connect(ctx.url);
    expect(await client.send('game:draw', {})).toMatchObject({ errorCode: 'NOT_AUTHENTICATED' });
    await client.create('Deneme');
    const emit = client.socket.emitWithAck.bind(client.socket) as (
      e: string,
      p: unknown,
    ) => Promise<unknown>;
    expect(
      await emit('game:draw', { commandId: 'x', expectedVersion: 1, payload: {} }),
    ).toMatchObject({
      errorCode: 'INVALID_PAYLOAD',
    });
    expect(
      await emit('game:draw', {
        commandId: 'abcdefgh',
        expectedVersion: 1,
        payload: { extra: true },
      }),
    ).toMatchObject({ errorCode: 'INVALID_PAYLOAD' });
    client.close();
  });

  it('health endpoint reports ok', async () => {
    const res = await fetch(`${ctx.url}/health`);
    expect(res.status).toBe(200);
  });
});
