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

async function passAllSpecials(clients: TestClient[]): Promise<void> {
  for (const client of clients) {
    if (clients[0]?.publicState?.phase !== 'SPECIAL_TURNS') return;
    await sync(clients, await client.must('game:passSpecial', {}));
  }
}

async function lockFirstComments(clients: TestClient[]): Promise<void> {
  for (const client of clients) {
    const comment = client.privateState?.hand.find((card) => card.kind === 'comment');
    if (comment === undefined) throw new Error('no comment');
    await sync(
      clients,
      await client.must('game:selectComment', { instanceIds: [comment.instanceId] }),
    );
    await sync(clients, await client.must('game:lockComment', {}));
  }
}

async function passNotes(clients: TestClient[]): Promise<void> {
  const owner = clients[0];
  while (owner?.publicState?.phase === 'NOTE_WINDOW') {
    const current = byId(clients, owner.publicState.currentPlayerId);
    await sync(clients, await current.must('game:passNote', {}));
  }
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
    await passAllSpecials(clients);
    const [first] = clients;
    const comment = first?.privateState?.hand.find((card) => card.kind === 'comment');
    if (first === undefined || comment === undefined) throw new Error('setup');
    await first.must('game:selectComment', { instanceIds: [comment.instanceId] });
    await first.must('game:lockComment', {});

    for (const client of clients) {
      const others = clients.filter((other) => other !== client);
      const received = JSON.stringify(client.received);
      for (const other of others) {
        for (const card of other.privateState?.hand ?? []) {
          expect(received).not.toContain(`"${card.instanceId}"`);
        }
      }
    }
    const intruder = clients[1];
    await sync(clients, first.room?.version ?? 0);
    expect(
      await intruder?.send('game:selectComment', { instanceIds: [comment.instanceId] }),
    ).toMatchObject({ ok: false, errorCode: 'CARD_NOT_IN_HAND' });
    closeAll(clients);
  });

  it('T21: the same commandId applies once; an old version is rejected', async () => {
    const clients = await startedGame(ctx.url, 3);
    const owner = clients[0];
    if (owner === undefined) throw new Error('setup');
    const version = owner.room?.version ?? 0;
    const commandId = randomUUID();
    const first = await owner.send('game:draw', {}, { commandId, expectedVersion: version });
    const again = await owner.send('game:draw', {}, { commandId, expectedVersion: version });
    expect(first).toEqual({ ok: true, version: version + 1 });
    expect(again).toEqual(first);
    await owner.until(() => owner.privateState?.hand.length === 7);
    const stale = await owner.send('game:passSpecial', {}, { expectedVersion: version });
    expect(stale).toEqual({ ok: false, errorCode: 'STALE_VERSION', version: version + 1 });
    expect(owner.privateState?.hand).toHaveLength(7);
    closeAll(clients);
  });

  it('T22: two simultaneous commands are serialized; exactly one wins', async () => {
    const clients = await startedGame(ctx.url, 3);
    const owner = clients[0];
    if (owner === undefined) throw new Error('setup');
    const version = owner.room?.version ?? 0;
    const results = await Promise.all([
      owner.send('game:draw', {}, { expectedVersion: version }),
      owner.send('game:passSpecial', {}, { expectedVersion: version }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, errorCode: 'STALE_VERSION', version: version + 1 },
    ]);
    closeAll(clients);
  });

  it('plays a full round: specials, hidden selection, reveal, owner decision, next round', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second] = clients;
    if (owner === undefined || second === undefined) throw new Error('setup');
    await passAllSpecials(clients);
    expect(owner.publicState?.phase).toBe('COMMENT_SELECTION');
    await lockFirstComments(clients);
    await owner.until(() => ['NOTE_WINDOW', 'DISCUSSION'].includes(owner.publicState?.phase ?? ''));
    await passNotes(clients);
    await owner.until(() => owner.publicState?.phase === 'DISCUSSION');
    expect(owner.publicState?.revealedEntries).toHaveLength(3);

    expect(await second.send('game:chooseWinner', { winnerId: second.id })).toMatchObject({
      errorCode: 'NOT_OWNER',
    });
    await owner.must('game:chooseWinner', { winnerId: second.id });
    await second.until(() => second.privateState?.hand.length === 5);
    await owner.must('game:nextRound', {});
    await owner.until(() => owner.publicState?.round === 2);
    expect(owner.publicState?.currentPlayerId).toBeNull();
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
    await owner.until(() => owner.publicState?.pendingJoins.length === 1);
    await late.until(() => late.publicState !== null);
    expect(late.privateState).toBeNull();

    await passAllSpecials(clients);
    for (const client of clients) await sync(clients, await client.must('game:passComment', {}));
    await owner.until(() => owner.publicState?.phase === 'DISCUSSION');
    await owner.must('game:skipWinner', {});
    await owner.must('game:nextRound', {});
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
    const timers = {
      specialTurnMs: 30_000,
      selectionMs: null,
      attackResponseMs: 20_000,
      discussionMs: null,
    };
    await owner.must('room:updateSettings', { timers });
    const newcomer = await TestClient.connect(ctx.url);
    expect(await newcomer.join(owner.session?.roomCode ?? '', 'Yeni')).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.members.length === 2);
    await owner.must('room:approve', { playerId: newcomer.id });
    expect(owner.publicState?.rankings).toEqual(completedRankings);
    expect(owner.room).toMatchObject({ status: 'finished', settings: { timers } });
    await owner.must('game:rematch', {});
    await newcomer.until(() => newcomer.privateState?.hand.length === 6);
    expect(owner.publicState).toMatchObject({ phase: 'SPECIAL_TURNS', round: 1, rankings: [] });
    expect(owner.room?.settings.timers).toEqual(timers);
    expect(owner.privateState?.hand).toHaveLength(6);
    closeAll([...clients, newcomer]);
  });
});
