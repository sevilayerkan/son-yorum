import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TestClient,
  closeAll,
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

function byId(clients: TestClient[], id: string | null | undefined): TestClient {
  const found = clients.find((client) => client.id === id);
  if (found === undefined) throw new Error(`no client ${String(id)}`);
  return found;
}

function currentPlayer(clients: TestClient[]): TestClient {
  return byId(clients, clients[0]?.publicState?.currentPlayerId);
}

/** Each seated player locks one comment. Stops when the tweet opens for judgement. */
async function submitAround(clients: TestClient[]): Promise<void> {
  for (let step = 0; step < 8; step += 1) {
    const table = clients[0]?.publicState;
    if (table?.phase !== 'TURN') return;
    const player = currentPlayer(clients);
    const comment = player.privateState?.hand.find((card) => card.kind === 'comment');
    if (comment === undefined) throw new Error('no comment');
    await sync(
      clients,
      await player.must('game:playComment', { instanceIds: [comment.instanceId] }),
    );
  }
  throw new Error('submissions did not finish');
}

describe('game over sockets', () => {
  it('T01: deals 5 comments + 1 special to every player and shows only counts publicly', async () => {
    const clients = await startedGame(ctx.url, 3);
    for (const client of clients) {
      const hand = client.privateState?.hand ?? [];
      expect(hand.filter((card) => card.kind === 'comment')).toHaveLength(5);
      expect(hand.filter((card) => card.kind === 'special')).toHaveLength(1);
      expect(client.publicState?.players.map((p) => p.handCount)).toEqual([6, 6, 6]);
      expect(client.room?.status).toBe('playing');
    }
    closeAll(clients);
  });

  it('T04/T23: no client ever receives another player’s cards or selection', async () => {
    const clients = await startedGame(ctx.url, 3);
    const player = currentPlayer(clients);
    const comment = player.privateState?.hand.find((card) => card.kind === 'comment');
    if (comment === undefined) throw new Error('setup');
    await sync(
      clients,
      await player.must('game:playComment', { instanceIds: [comment.instanceId] }),
    );

    for (const client of clients) {
      const received = JSON.stringify(client.received);
      for (const other of clients) {
        if (other === client) continue;
        for (const card of other.privateState?.hand ?? []) {
          expect(received).not.toContain(`"${card.instanceId}"`);
        }
      }
      if (client !== player) expect(received).not.toContain(`"${comment.instanceId}"`);
    }
    const intruder = clients.find((client) => client !== player);
    expect(
      await intruder?.send('game:playComment', { instanceIds: [comment.instanceId] }),
    ).toMatchObject({ ok: false });
    closeAll(clients);
  });

  it('T21: the same commandId applies once; an old version is rejected', async () => {
    const clients = await startedGame(ctx.url, 3);
    const player = currentPlayer(clients);
    const version = player.room?.version ?? 0;
    const commandId = randomUUID();
    const first = await player.send('game:draw', {}, { commandId, expectedVersion: version });
    const again = await player.send('game:draw', {}, { commandId, expectedVersion: version });
    expect(first).toEqual({ ok: true, version: version + 1 });
    expect(again).toEqual(first);
    await player.until(() => player.privateState?.hand.length === 7);
    const stale = await player.send('game:keepDrawn', {}, { expectedVersion: version });
    expect(stale).toEqual({ ok: false, errorCode: 'STALE_VERSION', version: version + 1 });
    expect(player.privateState?.hand).toHaveLength(7);
    closeAll(clients);
  });

  it('T22: two simultaneous commands are serialized; exactly one wins', async () => {
    const clients = await startedGame(ctx.url, 3);
    const player = currentPlayer(clients);
    const version = player.room?.version ?? 0;
    const comment = player.privateState?.hand.find((card) => card.kind === 'comment');
    if (comment === undefined) throw new Error('setup');
    const results = await Promise.all([
      player.send('game:draw', {}, { expectedVersion: version }),
      player.send(
        'game:playComment',
        { instanceIds: [comment.instanceId] },
        { expectedVersion: version },
      ),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, errorCode: 'STALE_VERSION', version: version + 1 },
    ]);
    closeAll(clients);
  });

  it('plays a tweet: hidden comments, reveal, host pick, automatic next tweet', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second] = clients;
    if (owner === undefined || second === undefined) throw new Error('setup');
    expect(owner.publicState?.phase).toBe('TURN');
    expect(owner.publicState?.currentPlayerId).toEqual(expect.any(String));
    await submitAround(clients);
    expect(owner.publicState?.phase).toBe('EVALUATION');
    expect(owner.publicState?.revealedEntries).toHaveLength(3);
    const winning = owner.publicState?.revealedEntries[0]?.cards[0];
    const winnerId = owner.publicState?.revealedEntries[0]?.playerId;
    if (winning === undefined || winnerId === undefined) throw new Error('no revealed comment');

    expect(
      await second.send('game:chooseWinner', { commentInstanceId: winning.instanceId }),
    ).toMatchObject({ errorCode: 'NOT_OWNER' });
    await owner.must('game:chooseWinner', { commentInstanceId: winning.instanceId });
    await owner.until(() => owner.publicState?.round === 2);
    expect(owner.publicState?.phase).toBe('TURN');
    expect(owner.publicState?.currentPlayerId).toBe(winnerId);
    expect(owner.events.some((e) => e.type === 'winnerChosen')).toBe(true);
    expect(second.events).toEqual([]);
    closeAll(clients);
  });

  it('T17: a late player is approved, then dealt in at the next round', async () => {
    const clients = await startedGame(ctx.url, 2);
    const [owner] = clients;
    if (owner === undefined) throw new Error('setup');
    const late = await TestClient.connect(ctx.url);
    const ack = await late.join(owner.session?.roomCode ?? '', 'Geççi');
    expect(ack.ok).toBe(true);
    await owner.until(() => owner.room?.members.some((m) => m.id === late.id) === true);
    await owner.must('room:approve', { playerId: late.id });
    await late.until(
      () => late.room?.members.find((member) => member.id === late.id)?.role === 'player',
    );
    expect(late.privateState).toBeNull();

    await submitAround(clients);
    const winning = owner.publicState?.revealedEntries[0]?.cards[0];
    if (winning === undefined) throw new Error('no revealed comment');
    await owner.must('game:chooseWinner', { commentInstanceId: winning.instanceId });
    await late.until(() => late.privateState?.hand.length === 6);
    expect(owner.publicState?.players.map((p) => p.id)).toContain(late.id);
    closeAll([...clients, late]);
  });

  it('a player who leaves mid-game is marked as left and ranked last', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second, third] = clients;
    if (!owner || !second || !third) throw new Error('setup');
    const left = await third.send('room:leave', {});
    if (!left.ok) throw new Error(left.errorCode);
    await sync([owner, second], left.version);
    expect(owner.publicState?.players.find((p) => p.id === third.id)?.status).toBe('left');
    expect(await second.send('room:leave', {})).toMatchObject({ ok: true });
    await owner.until(() => owner.publicState?.phase === 'FINISHED');
    expect(owner.publicState?.rankings).toEqual([owner.id, second.id, third.id]);
    expect(owner.room?.status).toBe('finished');
    closeAll(clients);
  });

  it('T28: a rematch starts a fresh game with the remaining players', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second, third] = clients;
    if (!owner || !second || !third) throw new Error('setup');
    const left = await third.send('room:leave', {});
    if (!left.ok) throw new Error(left.errorCode);
    await sync([owner, second], left.version);
    expect(await second.send('room:leave', {})).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.status === 'finished');
    const completedRankings = owner.publicState?.rankings;
    const timers = { normalTurnMs: 30_000, reactionMs: 20_000, evaluationMs: null };
    await owner.must('room:updateSettings', { timers });
    const newcomer = await TestClient.connect(ctx.url);
    expect(await newcomer.join(owner.session?.roomCode ?? '', 'Yeni')).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.members.length === 2);
    await owner.must('room:approve', { playerId: newcomer.id });
    expect(owner.publicState?.rankings).toEqual(completedRankings);
    expect(owner.room).toMatchObject({ status: 'finished', settings: { timers } });
    await owner.must('game:rematch', {});
    await newcomer.until(() => newcomer.privateState?.hand.length === 6);
    expect(owner.publicState).toMatchObject({
      phase: 'TURN',
      round: 1,
      rankings: [],
      retweetMemory: null,
      direction: 1,
    });
    expect(owner.room?.settings.timers).toEqual(timers);
    expect(owner.privateState?.hand).toHaveLength(6);
    closeAll([...clients, newcomer]);
  });
});
