import { randomUUID } from 'node:crypto';
import type { TimerSettings } from '@son-yorum/engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRoom, updateSettings } from '../src/rooms/logic.js';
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

const NO_TIMERS: TimerSettings = { normalTurnMs: null, reactionMs: null, evaluationMs: null };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function byId(clients: TestClient[], id: string | null | undefined): TestClient {
  const found = clients.find((client) => client.id === id);
  if (found === undefined) throw new Error(`no client ${String(id)}`);
  return found;
}

async function voteRoom(
  url: string,
  count: number,
  timers: TimerSettings = NO_TIMERS,
): Promise<TestClient[]> {
  const clients = await roomWithPlayers(url, count);
  const [owner] = clients;
  if (owner === undefined) throw new Error('no owner');
  await sync(clients, await owner.must('room:updateSettings', { timers, evaluationMode: 'vote' }));
  await sync(clients, await owner.must('game:start', {}));
  await Promise.all(clients.map((client) => client.until(() => client.privateState !== null)));
  return clients;
}

/** Every connected owed player locks one comment until the evaluation opens. */
async function submitAround(clients: TestClient[]): Promise<void> {
  for (let step = 0; step < 20; step += 1) {
    const table = clients[0]?.publicState;
    if (table?.phase !== 'TURN') return;
    const player = byId(clients, table.currentPlayerId);
    const comment = player.privateState?.hand.find((card) => card.kind === 'comment');
    if (comment === undefined) throw new Error('no comment');
    await sync(
      clients,
      await player.must('game:playComment', { instanceIds: [comment.instanceId] }),
    );
  }
  throw new Error('submissions did not finish');
}

function commentOf(client: TestClient, playerId: string): string {
  const entry = client.publicState?.revealedEntries.find((item) => item.playerId === playerId);
  const id = entry?.cards[0]?.instanceId;
  if (id === undefined) throw new Error(`no revealed comment for ${playerId}`);
  return id;
}

/** Waits until every client has seen the server's current room version. */
async function settled(server: TestServer, code: string, clients: TestClient[]): Promise<void> {
  await sleep(50);
  const version = server.server.manager.snapshot(code)?.version ?? 0;
  await Promise.all(clients.map((client) => client.until(() => client.room?.version === version)));
}

async function eventCount(server: TestServer, code: string, type: string): Promise<number> {
  const result = await server.pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM room_events e JOIN rooms r ON r.id = e.room_id
     WHERE r.code = $1 AND e.type = $2`,
    [code, type],
  );
  return result.rows[0]?.count ?? 0;
}

describe('voting settings and start', () => {
  it('lets only the owner choose voting in the lobby and shows it to everyone', async () => {
    const clients = await roomWithPlayers(ctx.url, 3);
    const [owner, second] = clients;
    if (!owner || !second) throw new Error('setup');
    expect(
      await second.send('room:updateSettings', { timers: NO_TIMERS, evaluationMode: 'vote' }),
    ).toMatchObject({ ok: false, errorCode: 'NOT_OWNER' });
    const timers = { ...NO_TIMERS, voteMs: 30_000 };
    await sync(
      clients,
      await owner.must('room:updateSettings', { timers, evaluationMode: 'vote' }),
    );
    expect(second.room?.settings).toEqual({
      timers,
      evaluationMode: 'vote',
      startingComments: 5,
      deckLanguage: 'tr',
      capsOnly: false,
    });
    await sync(clients, await owner.must('room:updateSettings', { timers: NO_TIMERS }));
    expect(second.room?.settings.evaluationMode).toBe('vote');
    await sync(clients, await owner.must('game:start', {}));
    expect(
      await owner.send('room:updateSettings', { timers: NO_TIMERS, evaluationMode: 'host' }),
    ).toMatchObject({ ok: false, errorCode: 'NOT_IN_LOBBY' });
    expect(owner.publicState?.evaluationMode).toBe('vote');
    closeAll(clients);
  });

  it('needs three connected humans to start a voting match', async () => {
    const pair = await roomWithPlayers(ctx.url, 2);
    const [pairOwner] = pair;
    if (!pairOwner) throw new Error('setup');
    await pairOwner.must('room:updateSettings', { timers: NO_TIMERS, evaluationMode: 'vote' });
    expect(await pairOwner.send('game:start', {})).toMatchObject({
      ok: false,
      errorCode: 'NOT_ENOUGH_VOTERS',
    });
    expect(pairOwner.room?.status).toBe('lobby');

    const trio = await roomWithPlayers(ctx.url, 3);
    const [owner, , third] = trio;
    if (!owner || !third) throw new Error('setup');
    await owner.must('room:updateSettings', { timers: NO_TIMERS, evaluationMode: 'vote' });
    third.close();
    await owner.until(
      () => owner.room?.members.find((m) => m.id === third.id)?.connected === false,
    );
    expect(await owner.send('game:start', {})).toMatchObject({
      ok: false,
      errorCode: 'NOT_ENOUGH_VOTERS',
    });
    closeAll([...pair, ...trio]);
  });

  it('refuses voting in a single-player room', () => {
    const room = createRoom({
      id: randomUUID(),
      code: 'ABCDEF',
      ownerId: 'h',
      nickname: 'İnsan',
      tokenHash: 'x'.repeat(64),
      now: 0,
    });
    room.mode = 'single';
    expect(updateSettings(room, 'h', NO_TIMERS, { evaluationMode: 'vote' })).toEqual({
      ok: false,
      errorCode: 'SOLO_PRIVATE',
    });
    expect(updateSettings(room, 'h', NO_TIMERS, { evaluationMode: 'host' }).ok).toBe(true);
  });
});

describe('voting', () => {
  it('collects secret votes, reveals only totals and starts the next tweet', async () => {
    const clients = await voteRoom(ctx.url, 3);
    const [owner, second, third] = clients;
    if (!owner?.session || !second || !third) throw new Error('setup');
    await submitAround(clients);
    expect(owner.publicState?.phase).toBe('EVALUATION');
    expect(owner.publicState?.vote).toEqual({ stage: 'voting', votedCount: 0, tiedIds: [] });
    expect(second.privateState?.allowedActions).toContain('castVote');
    expect(owner.privateState?.allowedActions).not.toContain('chooseWinner');
    const pick = commentOf(owner, owner.id);
    expect(await owner.send('game:chooseWinner', { commentInstanceId: pick })).toMatchObject({
      errorCode: 'VOTING_OPEN',
    });

    await sync(clients, await second.must('game:castVote', { commentInstanceId: pick }));
    expect(owner.publicState?.vote?.votedCount).toBe(1);
    expect(second.privateState?.myVote).toBe(pick);
    expect(owner.privateState?.myVote).toBeNull();
    expect(third.privateState?.myVote).toBeNull();
    const ownerVotes = owner.events.filter((event) => event.type === 'voteCast');
    expect(ownerVotes).toEqual([{ type: 'voteCast', votedCount: 1 }]);
    for (const client of clients) {
      expect(JSON.stringify(client.received)).not.toContain('ballots');
      if (client !== second)
        expect(JSON.stringify(client.received)).not.toContain(`"myVote":"${pick}"`);
    }
    expect(ctx.server.manager.snapshot(owner.session.roomCode)?.game?.vote?.ballots).toEqual({
      [second.id]: pick,
    });

    await sync(clients, await owner.must('game:castVote', { commentInstanceId: pick }));
    await sync(clients, await third.must('game:castVote', { commentInstanceId: pick }));
    await owner.until(() => owner.publicState?.round === 2);
    expect(owner.publicState?.phase).toBe('TURN');
    expect(owner.publicState?.lastRoundResult).toEqual({
      winnerId: owner.id,
      commentInstanceId: pick,
    });
    expect(
      third.publicState?.lastVote?.tally.find((entry) => entry.instanceId === pick)?.votes,
    ).toBe(3);
    expect(owner.events).toContainEqual({ type: 'winnerChosen', winnerId: owner.id, via: 'vote' });
    expect(second.events).toEqual([]);
    expect(ctx.server.manager.snapshot(owner.session.roomCode)?.game?.vote).toBeNull();
    expect(await eventCount(ctx, owner.session.roomCode, 'winnerChosen')).toBe(1);
    closeAll(clients);
  });

  it('applies a repeated commandId once and keeps a vote immutable', async () => {
    const clients = await voteRoom(ctx.url, 3);
    const [owner, second] = clients;
    if (!owner?.session || !second) throw new Error('setup');
    await submitAround(clients);
    const version = second.room?.version ?? 0;
    const commandId = randomUUID();
    const pick = commentOf(owner, owner.id);
    const first = await second.send(
      'game:castVote',
      { commentInstanceId: pick },
      { commandId, expectedVersion: version },
    );
    const again = await second.send(
      'game:castVote',
      { commentInstanceId: pick },
      { commandId, expectedVersion: version },
    );
    expect(first).toEqual({ ok: true, version: version + 1 });
    expect(again).toEqual(first);
    await sync(clients, version + 1);
    expect(owner.publicState?.vote?.votedCount).toBe(1);
    const changed = await second.send('game:castVote', {
      commentInstanceId: commentOf(owner, second.id),
    });
    expect(changed).toMatchObject({ ok: false, errorCode: 'ALREADY_VOTED' });
    expect(second.privateState?.myVote).toBe(pick);
    expect(await eventCount(ctx, owner.session.roomCode, 'voteCast')).toBe(1);
    closeAll(clients);
  });

  it('serializes simultaneous votes; stale ones succeed on a retry with the same commandId', async () => {
    const clients = await voteRoom(ctx.url, 4);
    const [owner] = clients;
    if (!owner?.session) throw new Error('setup');
    await submitAround(clients);
    const version = owner.room?.version ?? 0;
    const pick = commentOf(owner, owner.id);
    const ids = clients.map(() => randomUUID());
    const results = await Promise.all(
      clients.map((client, index) =>
        client.send(
          'game:castVote',
          { commentInstanceId: pick },
          { commandId: ids[index] ?? '', expectedVersion: version },
        ),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.flatMap((result) => (result.ok ? [] : [result.errorCode])).sort()).toEqual([
      'STALE_VERSION',
      'STALE_VERSION',
      'STALE_VERSION',
    ]);
    for (let round = 0; round < 4; round += 1) {
      for (const [index, client] of clients.entries()) {
        if (results[index]?.ok) continue;
        const retried = await client.send(
          'game:castVote',
          { commentInstanceId: pick },
          { commandId: ids[index] ?? '', expectedVersion: owner.room?.version ?? 0 },
        );
        if (retried.ok) results[index] = retried;
        else await sleep(20);
      }
    }
    expect(results.every((result) => result.ok)).toBe(true);
    await owner.until(() => owner.publicState?.round === 2);
    expect(
      owner.publicState?.lastVote?.tally.find((entry) => entry.instanceId === pick)?.votes,
    ).toBe(4);
    expect(await eventCount(ctx, owner.session.roomCode, 'voteCast')).toBe(4);
    expect(await eventCount(ctx, owner.session.roomCode, 'votingClosed')).toBe(1);
    expect(await eventCount(ctx, owner.session.roomCode, 'winnerChosen')).toBe(1);
    closeAll(clients);
  });

  it('lets the host break a tie among the tied comments only', async () => {
    const clients = await voteRoom(ctx.url, 4);
    const [owner, second, third, fourth] = clients;
    if (!owner || !second || !third || !fourth) throw new Error('setup');
    await submitAround(clients);
    const a = commentOf(owner, owner.id);
    const b = commentOf(owner, second.id);
    const untied = commentOf(owner, third.id);
    await sync(clients, await owner.must('game:castVote', { commentInstanceId: a }));
    await sync(clients, await second.must('game:castVote', { commentInstanceId: b }));
    await sync(clients, await third.must('game:castVote', { commentInstanceId: a }));
    await sync(clients, await fourth.must('game:castVote', { commentInstanceId: b }));
    expect(owner.publicState?.vote?.stage).toBe('tieBreak');
    expect([...(owner.publicState?.vote?.tiedIds ?? [])].sort()).toEqual([a, b].sort());
    expect(second.publicState?.lastVote?.tally.map((entry) => entry.votes).sort()).toEqual([
      0, 0, 2, 2,
    ]);
    expect(await second.send('game:chooseWinner', { commentInstanceId: a })).toMatchObject({
      errorCode: 'NOT_OWNER',
    });
    expect(await owner.send('game:chooseWinner', { commentInstanceId: untied })).toMatchObject({
      errorCode: 'NOT_TIED',
    });
    expect(await third.send('game:castVote', { commentInstanceId: a })).toMatchObject({
      errorCode: 'VOTING_CLOSED',
    });
    await owner.must('game:chooseWinner', { commentInstanceId: b });
    await owner.until(() => owner.publicState?.round === 2);
    expect(owner.events).toContainEqual({
      type: 'winnerChosen',
      winnerId: second.id,
      via: 'tieBreak',
    });
    closeAll(clients);
  });

  it('excuses a disconnected non-voter at once and lets a returning player vote', async () => {
    const local = await startTestServer({ disconnectGraceMs: 60_000 });
    try {
      const clients = await voteRoom(local.url, 4);
      const [owner, second, third, fourth] = clients;
      if (!owner || !second?.session || !third || !fourth?.session) throw new Error('setup');
      await submitAround(clients);
      const pick = commentOf(owner, third.id);
      await sync(clients, await second.must('game:castVote', { commentInstanceId: pick }));

      second.close();
      await owner.until(
        () => owner.room?.members.find((m) => m.id === second.id)?.connected === false,
      );
      const back = await TestClient.connect(local.url);
      await back.resume(second.session.roomCode, second.session.token);
      await back.until(() => back.privateState !== null);
      expect(back.privateState?.myVote).toBe(pick);
      expect(back.publicState?.vote?.votedCount).toBe(1);

      fourth.close();
      await owner.until(
        () => owner.room?.members.find((m) => m.id === fourth.id)?.connected === false,
      );
      const returned = await TestClient.connect(local.url);
      await returned.resume(fourth.session.roomCode, fourth.session.token);
      await returned.until(
        () => returned.privateState?.allowedActions.includes('castVote') === true,
      );
      await returned.must('game:castVote', { commentInstanceId: pick });

      await owner.must('game:castVote', { commentInstanceId: pick });
      expect(owner.publicState?.phase).toBe('EVALUATION');
      third.close();
      await owner.until(() => owner.publicState?.round === 2);
      expect(owner.publicState?.lastVote?.closedBy).toBe('allVoted');
      expect(owner.publicState?.lastRoundResult?.winnerId).toBe(third.id);
      closeAll([owner, back, returned]);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });

  it('blocks voting while paused and completes after the pause ends', async () => {
    const local = await startTestServer({ disconnectGraceMs: 60_000 });
    try {
      const clients = await voteRoom(local.url, 3);
      const [owner, second, third] = clients;
      if (!owner || !second?.session || !third) throw new Error('setup');
      await submitAround(clients);
      const pick = commentOf(owner, owner.id);
      second.close();
      third.close();
      await owner.until(() => owner.room?.paused === true);
      expect(await owner.send('game:castVote', { commentInstanceId: pick })).toMatchObject({
        ok: false,
        errorCode: 'VOTING_PAUSED',
      });
      expect(owner.privateState?.allowedActions).not.toContain('castVote');
      expect(owner.publicState?.vote?.stage).toBe('voting');
      const back = await TestClient.connect(local.url);
      await back.resume(second.session.roomCode, second.session.token);
      await owner.until(() => owner.room?.paused === false);
      await settled(local, second.session.roomCode, [owner, back]);
      await owner.must('game:castVote', { commentInstanceId: pick });
      expect(owner.publicState?.phase).toBe('EVALUATION');
      await settled(local, second.session.roomCode, [owner, back]);
      await back.must('game:castVote', { commentInstanceId: pick });
      await owner.until(() => owner.publicState?.round === 2);
      expect(owner.publicState?.lastRoundResult?.winnerId).toBe(owner.id);
      closeAll([owner, back]);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });

  it('keeps the comment and the ballot of a player who leaves, and a leave can complete the vote', async () => {
    const clients = await voteRoom(ctx.url, 4);
    const [owner, second, third, fourth] = clients;
    if (!owner?.session || !second || !third || !fourth) throw new Error('setup');
    await submitAround(clients);
    const leaverComment = commentOf(owner, third.id);
    await sync(clients, await third.must('game:castVote', { commentInstanceId: leaverComment }));
    const left = await third.send('room:leave', {});
    if (!left.ok) throw new Error(left.errorCode);
    const rest = [owner, second, fourth];
    await sync(rest, left.version);
    expect(owner.publicState?.players.find((p) => p.id === third.id)?.status).toBe('left');
    expect(owner.publicState?.revealedEntries.some((entry) => entry.playerId === third.id)).toBe(
      true,
    );
    expect(owner.publicState?.vote?.votedCount).toBe(1);
    await sync(rest, await owner.must('game:castVote', { commentInstanceId: leaverComment }));
    await sync(
      rest,
      await second.must('game:castVote', { commentInstanceId: commentOf(owner, second.id) }),
    );
    expect(owner.publicState?.phase).toBe('EVALUATION');
    const gone = await fourth.send('room:leave', {});
    if (!gone.ok) throw new Error(gone.errorCode);
    await owner.until(() => owner.publicState?.round === 2);
    expect(owner.publicState?.lastRoundResult).toEqual({
      winnerId: third.id,
      commentInstanceId: leaverComment,
    });
    expect(
      owner.publicState?.lastVote?.tally.find((entry) => entry.instanceId === leaverComment)?.votes,
    ).toBe(2);
    closeAll([owner, second]);
  });

  it('counts submitted votes on timeout; a vote queued before the timer still counts', async () => {
    const local = await startTestServer();
    try {
      const clients = await voteRoom(local.url, 3, { ...NO_TIMERS, voteMs: 10_000 });
      const [owner, second, third] = clients;
      if (!owner || !second || !third) throw new Error('setup');
      await submitAround(clients);
      expect((owner.publicState?.deadlineAt ?? 0) - (owner.publicState?.awaitStartedAt ?? 0)).toBe(
        10_000,
      );
      const pick = commentOf(owner, third.id);
      await sync(clients, await second.must('game:castVote', { commentInstanceId: pick }));
      local.clock.offset += 11_000;
      const late = await owner.send('game:castVote', {
        commentInstanceId: commentOf(owner, owner.id),
      });
      expect(late.ok).toBe(true);
      await owner.until(
        () => owner.publicState?.lastVote !== null && owner.publicState?.lastVote !== undefined,
      );
      expect(owner.publicState?.lastVote?.closedBy).toBe('timeout');
      expect(owner.publicState?.lastVote?.tally.reduce((sum, entry) => sum + entry.votes, 0)).toBe(
        2,
      );
      expect(owner.publicState?.vote?.stage).toBe('tieBreak');
      expect(await third.send('game:castVote', { commentInstanceId: pick })).toMatchObject({
        errorCode: 'VOTING_CLOSED',
      });
      closeAll(clients);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });

  it('rejects a vote after the timer closed it, and zero votes fall back to a reminder-only host pick', async () => {
    const local = await startTestServer();
    try {
      const clients = await voteRoom(local.url, 3, {
        ...NO_TIMERS,
        evaluationMs: 10_000,
        voteMs: 10_000,
      });
      const [owner, second] = clients;
      if (!owner?.session || !second?.session) throw new Error('setup');
      await submitAround(clients);
      local.clock.offset += 11_000;
      const nudge = await TestClient.connect(local.url);
      await nudge.resume(second.session.roomCode, second.session.token);
      await owner.until(() => owner.publicState?.vote?.stage === 'hostPick');
      expect(owner.publicState?.lastVote?.tally.every((entry) => entry.votes === 0)).toBe(true);
      expect(
        await nudge.send('game:castVote', { commentInstanceId: commentOf(owner, owner.id) }),
      ).toMatchObject({
        errorCode: 'VOTING_CLOSED',
      });
      expect(owner.privateState?.allowedActions).toContain('chooseWinner');
      local.clock.offset += 11_000;
      const poke = await TestClient.connect(local.url);
      await poke.resume(owner.session.roomCode, owner.session.token);
      await poke.until(() => poke.publicState !== null);
      await sleep(200);
      expect(poke.publicState?.phase).toBe('EVALUATION');
      expect(poke.publicState?.vote?.stage).toBe('hostPick');
      await poke.must('game:chooseWinner', { commentInstanceId: commentOf(poke, second.id) });
      await poke.until(() => poke.publicState?.round === 2);
      expect(poke.events).toContainEqual({
        type: 'winnerChosen',
        winnerId: second.id,
        via: 'host',
      });
      closeAll([...clients, nudge, poke]);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });

  it('keeps ballots across a server restart', async () => {
    const first = await startTestServer();
    const clients = await voteRoom(first.url, 3);
    const [owner, second, third] = clients;
    if (!owner?.session || !second?.session || !third?.session) throw new Error('setup');
    await submitAround(clients);
    const pick = commentOf(owner, third.id);
    await sync(clients, await second.must('game:castVote', { commentInstanceId: pick }));
    closeAll(clients);
    await first.server.close();

    const second2 = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const sessions = [owner.session, second.session, third.session];
      const back = await Promise.all(sessions.map(() => TestClient.connect(second2.url)));
      for (const [index, client] of back.entries()) {
        const session = sessions[index];
        if (session === undefined) throw new Error('setup');
        expect(await client.resume(session.roomCode, session.token)).toMatchObject({ ok: true });
      }
      await Promise.all(back.map((client) => client.until(() => client.privateState !== null)));
      const [o, s, t] = back;
      if (!o || !s || !t) throw new Error('setup');
      await o.until(() => o.room?.paused === false);
      await settled(second2, owner.session.roomCode, back);
      expect(s.privateState?.myVote).toBe(pick);
      expect(o.publicState?.vote?.votedCount).toBe(1);
      await sync(back, await o.must('game:castVote', { commentInstanceId: pick }));
      await t.must('game:castVote', { commentInstanceId: pick });
      await o.until(() => o.publicState?.round === 2);
      expect(o.publicState?.lastRoundResult?.winnerId).toBe(third.id);
      closeAll(back);
    } finally {
      await second2.server.close();
      await first.pool.end();
    }
  });

  it('keeps the mode and timers on rematch, clears the vote, and re-checks three connected humans', async () => {
    const timers = { ...NO_TIMERS, voteMs: 20_000 };
    const clients = await voteRoom(ctx.url, 3, timers);
    const [owner, second, third] = clients;
    if (!owner?.session || !second || !third) throw new Error('setup');
    await submitAround(clients);
    await sync(
      clients,
      await second.must('game:castVote', { commentInstanceId: commentOf(owner, owner.id) }),
    );
    const left = await third.send('room:leave', {});
    if (!left.ok) throw new Error(left.errorCode);
    await sync([owner, second], left.version);
    expect(await second.send('room:leave', {})).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.status === 'finished');
    expect(owner.publicState?.vote).toBeNull();
    const joiners: TestClient[] = [];
    for (const name of ['Yeni1', 'Yeni2']) {
      if (joiners.length === 1) {
        expect(await owner.send('game:rematch', {})).toMatchObject({
          ok: false,
          errorCode: 'NOT_ENOUGH_VOTERS',
        });
      }
      const joiner = await TestClient.connect(ctx.url);
      expect(await joiner.join(owner.session.roomCode, name)).toMatchObject({ ok: true });
      await owner.until(() => owner.room?.members.some((m) => m.id === joiner.id) === true);
      await owner.must('room:approve', { playerId: joiner.id });
      joiners.push(joiner);
    }
    await owner.must('game:rematch', {});
    await Promise.all(
      joiners.map((joiner) => joiner.until(() => joiner.privateState?.hand.length === 6)),
    );
    expect(owner.room?.settings).toEqual({
      timers,
      evaluationMode: 'vote',
      startingComments: 5,
      deckLanguage: 'tr',
      capsOnly: false,
    });
    expect(owner.publicState).toMatchObject({
      phase: 'TURN',
      round: 1,
      evaluationMode: 'vote',
      vote: null,
      lastVote: null,
    });
    closeAll([owner, ...joiners]);
  });

  it('resolves a single remaining comment automatically and records it in analytics', async () => {
    const local = await startTestServer();
    try {
      const clients = await roomWithPlayers(local.url, 3);
      const [owner] = clients;
      if (!owner?.session) throw new Error('setup');
      await sync(clients, await owner.must('game:start', {}));
      await Promise.all(clients.map((client) => client.until(() => client.privateState !== null)));
      const roomId = local.server.manager.snapshot(owner.session.roomCode)?.id;
      const turnId = owner.publicState?.currentPlayerId;
      const actor = byId(clients, turnId);
      const others = clients.filter((client) => client !== actor);
      const returned: TestClient[] = [];
      for (const other of others) {
        const session = other.session;
        if (session === null) throw new Error('setup');
        other.close();
        await actor.until(
          () =>
            actor.publicState?.players.find((p) => p.id === other.id)?.selectionStatus === 'passed',
        );
        const back = await TestClient.connect(local.url);
        await back.resume(session.roomCode, session.token);
        await back.until(() => back.privateState !== null);
        returned.push(back);
      }
      await settled(local, owner.session.roomCode, [actor, ...returned]);
      const comment = actor.privateState?.hand.find((card) => card.kind === 'comment');
      if (comment === undefined) throw new Error('no comment');
      await actor.must('game:playComment', { instanceIds: [comment.instanceId] });
      await actor.until(() => actor.publicState?.round === 2);
      expect(actor.publicState?.lastRoundResult).toEqual({
        winnerId: actor.id,
        commentInstanceId: comment.instanceId,
      });
      // The first owner may have lost ownership while disconnected; history goes to the current one.
      const ownerId = local.server.manager.snapshot(owner.session.roomCode)?.ownerId;
      const ownerView = [actor, ...returned].find((client) => client.id === ownerId);
      await ownerView?.until(() => ownerView.events.some((e) => e.type === 'winnerChosen'));
      expect(ownerView?.events).toContainEqual({
        type: 'winnerChosen',
        winnerId: actor.id,
        via: 'auto',
      });
      const wins = await local.pool.query<{ content_id: string }>(
        `SELECT content_id FROM analytics_comment_wins w
         JOIN analytics_games g ON g.game_id = w.game_id WHERE g.room_id = $1`,
        [roomId],
      );
      expect(wins.rows).toEqual([{ content_id: comment.contentId }]);
      const evaluated = await local.pool.query<{ evaluated: number }>(
        `SELECT COALESCE(SUM(evaluated_human), 0)::int AS evaluated FROM analytics_games WHERE room_id = $1`,
        [roomId],
      );
      expect(evaluated.rows[0]?.evaluated).toBe(1);
      closeAll([actor, ...returned]);
    } finally {
      await local.server.close();
      await local.pool.end();
    }
  });

  it('records the vote-chosen catalog comment in analytics like a host pick', async () => {
    const clients = await voteRoom(ctx.url, 3);
    const [owner, second, third] = clients;
    if (!owner?.session || !second || !third) throw new Error('setup');
    const roomId = ctx.server.manager.snapshot(owner.session.roomCode)?.id;
    await submitAround(clients);
    const winning = owner.publicState?.revealedEntries.find((entry) => entry.playerId === second.id)
      ?.cards[0];
    if (winning === undefined) throw new Error('no comment');
    for (const client of clients) {
      await sync(
        clients,
        await client.must('game:castVote', { commentInstanceId: winning.instanceId }),
      );
    }
    await owner.until(() => owner.publicState?.round === 2);
    const wins = await ctx.pool.query<{ content_id: string; custom: boolean }>(
      `SELECT content_id, custom FROM analytics_comment_wins w
       JOIN analytics_games g ON g.game_id = w.game_id WHERE g.room_id = $1`,
      [roomId],
    );
    expect(wins.rows).toEqual([{ content_id: winning.contentId, custom: false }]);
    closeAll(clients);
  });
});

describe('legacy snapshots', () => {
  it('loads a pre-voting evaluation as host selection', async () => {
    const first = await startTestServer();
    const clients = await roomWithPlayers(first.url, 3);
    const [owner] = clients;
    if (!owner?.session) throw new Error('setup');
    await sync(clients, await owner.must('game:start', {}));
    await Promise.all(clients.map((client) => client.until(() => client.privateState !== null)));
    await submitAround(clients);
    const pick = commentOf(owner, owner.id);
    closeAll(clients);
    await first.server.close();

    const row = await first.pool.query<{ snapshot: Record<string, unknown> }>(
      'SELECT snapshot FROM rooms WHERE code = $1',
      [owner.session.roomCode],
    );
    const snapshot = row.rows[0]?.snapshot as {
      settings: Record<string, unknown>;
      game: Record<string, unknown> & {
        settings: Record<string, unknown> & { timers: Record<string, unknown> };
      };
    };
    delete snapshot.settings.evaluationMode;
    delete snapshot.game.settings.evaluationMode;
    delete snapshot.game.settings.timers.voteMs;
    delete snapshot.game.vote;
    delete snapshot.game.lastVote;
    await first.pool.query('UPDATE rooms SET snapshot = $2::jsonb WHERE code = $1', [
      owner.session.roomCode,
      JSON.stringify(snapshot),
    ]);

    const second = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const back = await TestClient.connect(second.url);
      expect(await back.resume(owner.session.roomCode, owner.session.token)).toMatchObject({
        ok: true,
      });
      await back.until(() => back.privateState !== null);
      expect(back.room?.settings.evaluationMode).toBe('host');
      expect(back.publicState).toMatchObject({
        phase: 'EVALUATION',
        evaluationMode: 'host',
        vote: null,
        lastVote: null,
      });
      expect(back.privateState?.allowedActions).toContain('chooseWinner');
      await back.must('game:chooseWinner', { commentInstanceId: pick });
      await back.until(() => back.publicState?.round === 2);
      back.close();
    } finally {
      await second.server.close();
      await first.pool.end();
    }
  });
});
