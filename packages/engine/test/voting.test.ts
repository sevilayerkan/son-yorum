import { describe, expect, it } from 'vitest';
import {
  autoActionFor,
  awaitedActions,
  candidateIds,
  checkInvariants,
  cloneState,
  createGame,
  reduce,
  shiftClocks,
  toPrivateView,
  toPublicView,
  type CommandContext,
  type GameCommand,
  type GameEvent,
  type GameState,
} from '../src/index.js';
import { card, fullCatalog, give, legalStep } from './helpers.js';

function voteGame(players = 3, seed = 1, mode: 'host' | 'vote' = 'vote'): GameState {
  const result = createGame(
    {
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${String(index + 1)}`,
        nickname: `Oyuncu ${String(index + 1)}`,
      })),
      ownerId: 'p1',
      catalog: fullCatalog(),
      seed,
      evaluationMode: mode,
      timers: { voteMs: 30_000 },
    },
    { now: 0 },
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

function step(
  state: GameState,
  command: GameCommand,
  context: Partial<CommandContext> = {},
): { state: GameState; events: GameEvent[] } {
  const before = cloneState(state);
  const result = reduce(state, command, { now: 1000, ...context });
  expect(state).toEqual(before);
  if (!result.ok) throw new Error(result.error.code);
  expect(checkInvariants(result.state)).toEqual([]);
  return { state: result.state, events: result.events };
}

function go(state: GameState, command: GameCommand, context: Partial<CommandContext> = {}) {
  return step(state, command, context).state;
}

function reject(
  state: GameState,
  command: GameCommand,
  code: string,
  context: Partial<CommandContext> = {},
): void {
  const before = cloneState(state);
  const result = reduce(state, command, { now: 1000, ...context });
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
  expect(state).toEqual(before);
}

/** Every owed player locks one comment, which opens the evaluation. */
function toEvaluation(start: GameState): GameState {
  let state = start;
  let guard = 0;
  while (state.phase === 'TURN' && guard < 40) {
    const actor = state.turnPlayerId;
    if (actor === null) break;
    state = go(state, {
      type: 'playComment',
      actorId: actor,
      instanceIds: [card(state, actor, 'comment')],
    });
    guard += 1;
  }
  expect(state.phase).toBe('EVALUATION');
  return state;
}

function commentOf(state: GameState, playerId: string): string {
  const id = state.submissions[playerId]?.commentIds[0];
  if (id === undefined) throw new Error(`no comment for ${playerId}`);
  return id;
}

const vote = (actorId: string, commentInstanceId: string): GameCommand => ({
  type: 'castVote',
  actorId,
  commentInstanceId,
});

describe('evaluation voting', () => {
  it('opens voting in a vote match and shows only the number of voters', () => {
    let state = toEvaluation(voteGame(3, 2));
    expect(state.vote?.stage).toBe('voting');
    expect(toPrivateView(state, 'p1').allowedActions).not.toContain('chooseWinner');
    expect(toPrivateView(state, 'p2').allowedActions).toContain('castVote');
    const target = commentOf(state, 'p3');
    const cast = step(state, vote('p2', target));
    state = cast.state;
    const view = toPublicView(state);
    expect(view.vote).toEqual({ stage: 'voting', votedCount: 1, tiedIds: [] });
    expect(view.lastVote).toBeNull();
    expect(JSON.stringify(view)).not.toContain('ballots');
    expect(JSON.stringify(cast.events)).not.toContain(target);
    expect(cast.events).toContainEqual({ type: 'voteCast', votedCount: 1 });
    expect(toPrivateView(state, 'p2').myVote).toBe(target);
    expect(toPrivateView(state, 'p3').myVote).toBeNull();
    expect(toPrivateView(state, 'p2').allowedActions).not.toContain('castVote');
  });

  it('resolves a unique leader exactly like the same host pick', () => {
    const voting = toEvaluation(voteGame(3, 3));
    const hosted = toEvaluation(voteGame(3, 3, 'host'));
    const winnerComment = commentOf(voting, 'p2');
    let state = go(voting, vote('p1', winnerComment));
    state = go(state, vote('p2', winnerComment));
    const closing = step(state, vote('p3', commentOf(state, 'p3')));
    const viaHost = go(hosted, {
      type: 'chooseWinner',
      actorId: 'p1',
      commentInstanceId: winnerComment,
    });
    expect(closing.events).toContainEqual({ type: 'winnerChosen', winnerId: 'p2', via: 'vote' });
    expect(closing.state.phase).toBe(viaHost.phase);
    expect(closing.state.hands).toEqual(viaHost.hands);
    expect(closing.state.discardPile).toEqual(viaHost.discardPile);
    expect(closing.state.drawPile).toEqual(viaHost.drawPile);
    expect(closing.state.turnPlayerId).toBe(viaHost.turnPlayerId);
    expect(closing.state.lastRoundResult).toEqual(viaHost.lastRoundResult);
    expect(closing.state.vote).toBeNull();
    expect(closing.state.lastVote?.closedBy).toBe('allVoted');
    expect(
      closing.state.lastVote?.tally.find((entry) => entry.instanceId === winnerComment)?.votes,
    ).toBe(2);
    for (const entry of closing.state.lastVote?.tally ?? []) {
      expect(Object.keys(entry).sort()).toEqual(['instanceId', 'ownerId', 'votes']);
    }
    expect(JSON.stringify(closing.events)).not.toContain('ballots');
  });

  it('lets the host break a tie among the tied comments only', () => {
    let state = toEvaluation(voteGame(4, 4));
    const a = commentOf(state, 'p1');
    const b = commentOf(state, 'p2');
    const untied = commentOf(state, 'p3');
    state = go(state, vote('p1', a));
    state = go(state, vote('p2', b));
    state = go(state, vote('p3', a));
    const tied = step(state, vote('p4', b));
    state = tied.state;
    expect(state.vote?.stage).toBe('tieBreak');
    expect([...(state.vote?.tiedIds ?? [])].sort()).toEqual([a, b].sort());
    expect(tied.events.some((event) => event.type === 'voteTied')).toBe(true);
    expect(
      toPublicView(state)
        .lastVote?.tally.map((entry) => entry.votes)
        .sort(),
    ).toEqual([0, 0, 2, 2]);
    reject(state, vote('p1', a), 'VOTING_CLOSED');
    reject(state, { type: 'chooseWinner', actorId: 'p2', commentInstanceId: a }, 'NOT_OWNER');
    reject(state, { type: 'chooseWinner', actorId: 'p1', commentInstanceId: untied }, 'NOT_TIED');
    reject(state, { type: 'autoAct', actorId: 'p1', kind: 'evaluation' }, 'NOTHING_TO_DO');
    expect(awaitedActions(state)[0]?.kind).toBe('evaluation');
    const picked = step(state, { type: 'chooseWinner', actorId: 'p1', commentInstanceId: b });
    expect(picked.events).toContainEqual({ type: 'winnerChosen', winnerId: 'p2', via: 'tieBreak' });
    expect(picked.state.phase).toBe('TURN');
  });

  it('counts submitted ballots on timeout and falls back to the host on zero votes', () => {
    let state = toEvaluation(voteGame(3, 5));
    expect(awaitedActions(state)[0]).toMatchObject({ kind: 'vote', durationMs: 30_000 });
    const pick = commentOf(state, 'p3');
    state = go(state, vote('p2', pick));
    const timed = step(state, { type: 'autoAct', actorId: 'p1', kind: 'vote' });
    expect(timed.events).toContainEqual({ type: 'winnerChosen', winnerId: 'p3', via: 'vote' });
    expect(timed.state.lastVote?.closedBy).toBe('timeout');
    reject(timed.state, { type: 'autoAct', actorId: 'p1', kind: 'vote' }, 'NOTHING_TO_DO');

    let empty = toEvaluation(voteGame(3, 6));
    empty = go(empty, { type: 'autoAct', actorId: 'p1', kind: 'vote' });
    expect(empty.vote?.stage).toBe('hostPick');
    expect(empty.lastVote?.tally.every((entry) => entry.votes === 0)).toBe(true);
    expect(toPrivateView(empty, 'p1').allowedActions).toContain('chooseWinner');
    reject(empty, { type: 'autoAct', actorId: 'p1', kind: 'evaluation' }, 'NOTHING_TO_DO');
    const any = commentOf(empty, 'p2');
    const hosted = step(empty, { type: 'chooseWinner', actorId: 'p1', commentInstanceId: any });
    expect(hosted.events).toContainEqual({ type: 'winnerChosen', winnerId: 'p2', via: 'host' });
  });

  it('lets finished players and the host vote, including for themselves', () => {
    const start = voteGame(4, 7);
    const finished = start.players.p4;
    if (finished === undefined) throw new Error('no p4');
    finished.status = 'finished';
    finished.rank = 1;
    finished.placement = 'finish';
    start.rankings = ['p4'];
    start.discardPile.push(...(start.hands.p4 ?? []));
    start.hands.p4 = [];
    if (start.turnPlayerId === 'p4') start.turnPlayerId = 'p1';
    let state = toEvaluation(start);
    expect(state.submissions.p4).toBeUndefined();
    state = go(state, vote('p4', commentOf(state, 'p2')));
    state = go(state, vote('p1', commentOf(state, 'p1')));
    expect(state.vote?.ballots).toEqual({ p4: commentOf(state, 'p2'), p1: commentOf(state, 'p1') });
  });

  it('treats each Flood comment as its own candidate', () => {
    let state = voteGame(3, 8);
    const flooder = state.turnPlayerId ?? 'p1';
    const floodId = give(state, flooder, 'flood');
    const comments = (state.hands[flooder] ?? []).filter(
      (id) => state.cards[id]?.kind === 'comment',
    );
    const first = comments[0] ?? '';
    const second = comments[1] ?? '';
    state = go(state, {
      type: 'playComment',
      actorId: flooder,
      instanceIds: [first, second],
      floodId,
    });
    state = toEvaluation(state);
    expect(candidateIds(state)).toEqual(expect.arrayContaining([first, second]));
    expect(candidateIds(state)).toHaveLength(4);
    const others = state.seatOrder.filter((id) => id !== flooder);
    state = go(state, vote(flooder, first));
    state = go(state, vote(others[0] ?? '', second));
    state = go(state, vote(others[1] ?? '', commentOf(state, others[1] ?? '')));
    expect(state.vote?.stage).toBe('tieBreak');
    expect(
      state.lastVote?.tally.filter((entry) => entry.ownerId === flooder).map((e) => e.votes),
    ).toEqual([1, 1]);
  });

  it('resolves a single remaining comment automatically in both modes', () => {
    for (const mode of ['host', 'vote'] as const) {
      let state = voteGame(3, 9, mode);
      const actor = state.turnPlayerId ?? 'p1';
      const only = card(state, actor, 'comment');
      state = go(state, { type: 'playComment', actorId: actor, instanceIds: [only] });
      let guard = 0;
      while (state.phase === 'TURN' && state.turnPlayerId !== null && guard < 5) {
        state = go(state, { type: 'connectionLapsed', actorId: state.turnPlayerId });
        guard += 1;
      }
      expect(state.phase).toBe('EVALUATION');
      expect(state.vote ?? null).toBeNull();
      const clock = awaitedActions(state)[0];
      expect(clock).toMatchObject({ kind: 'evaluation', durationMs: 0 });
      if (clock === undefined) throw new Error('no clock');
      expect(autoActionFor(state, clock)).toBe('autoAct');
      expect(toPrivateView(state, 'p1').allowedActions).not.toContain('chooseWinner');
      reject(state, vote('p2', only), 'NOT_VOTING');
      const resolved = step(state, { type: 'autoAct', actorId: 'p1', kind: 'evaluation' });
      expect(resolved.events).toContainEqual({
        type: 'winnerChosen',
        winnerId: actor,
        via: 'auto',
      });
      expect(resolved.state.phase).toBe('TURN');
      expect(resolved.state.round).toBe(2);
      expect(resolved.state.lastRoundResult).toEqual({ winnerId: actor, commentInstanceId: only });
      reject(
        resolved.state,
        { type: 'autoAct', actorId: 'p1', kind: 'evaluation' },
        'NOTHING_TO_DO',
      );
    }
  });

  it('resolves a single comment automatically in single-player too', () => {
    const created = createGame(
      {
        players: [
          { id: 'h', nickname: 'İnsan' },
          { id: 'b1', nickname: 'Bot 1' },
        ],
        ownerId: 'h',
        catalog: fullCatalog(),
        seed: 10,
        matchMode: 'single',
        humanId: 'h',
      },
      { now: 0 },
    );
    if (!created.ok) throw new Error(created.error.code);
    let state = created.state;
    const actor = state.turnPlayerId ?? 'h';
    state = go(state, {
      type: 'playComment',
      actorId: actor,
      instanceIds: [card(state, actor, 'comment')],
    });
    state = go(state, { type: 'connectionLapsed', actorId: state.turnPlayerId ?? '' });
    expect(state.phase).toBe('EVALUATION');
    const resolved = step(state, { type: 'autoAct', actorId: 'h', kind: 'evaluation' });
    expect(resolved.events).toContainEqual({ type: 'winnerChosen', winnerId: actor, via: 'auto' });
  });

  it('keeps a lone Flood in front of the host because it has two candidates', () => {
    let state = voteGame(3, 11, 'host');
    const flooder = state.turnPlayerId ?? 'p1';
    const floodId = give(state, flooder, 'flood');
    const comments = (state.hands[flooder] ?? []).filter(
      (id) => state.cards[id]?.kind === 'comment',
    );
    state = go(state, {
      type: 'playComment',
      actorId: flooder,
      instanceIds: [comments[0] ?? '', comments[1] ?? ''],
      floodId,
    });
    while (state.phase === 'TURN' && state.turnPlayerId !== null) {
      state = go(state, { type: 'connectionLapsed', actorId: state.turnPlayerId });
    }
    expect(state.phase).toBe('EVALUATION');
    expect(state.vote ?? null).toBeNull();
    expect(awaitedActions(state)[0]?.durationMs).toBeNull();
    reject(state, { type: 'autoAct', actorId: 'p1', kind: 'evaluation' }, 'NOTHING_TO_DO');
  });

  it('excuses a disconnected non-voter at once and lets a returning player vote', () => {
    let state = toEvaluation(voteGame(4, 12));
    const online = new Set(['p1', 'p2', 'p3']);
    state = go(state, vote('p1', commentOf(state, 'p2')), { connectedIds: online });
    state = go(state, vote('p2', commentOf(state, 'p1')), { connectedIds: online });
    expect(state.vote?.stage).toBe('voting');
    const back = go(state, vote('p4', commentOf(state, 'p3')));
    expect(back.vote?.ballots.p4).toBe(commentOf(state, 'p3'));
    reject(state, { type: 'syncVote', actorId: 'p1' }, 'NOTHING_TO_DO', { connectedIds: online });
    const closed = step(
      state,
      { type: 'syncVote', actorId: 'p1' },
      { connectedIds: new Set(['p1', 'p2']) },
    );
    expect(closed.state.vote?.stage).toBe('tieBreak');
    reject(closed.state, { type: 'syncVote', actorId: 'p1' }, 'NOTHING_TO_DO');
  });

  it('blocks voting, completion and the vote clock while paused', () => {
    let state = toEvaluation(voteGame(3, 13));
    const paused = new Set(['p1']);
    reject(state, vote('p1', commentOf(state, 'p2')), 'VOTING_PAUSED', { connectedIds: paused });
    expect(toPrivateView(state, 'p1', paused).allowedActions).not.toContain('castVote');
    state = go(state, vote('p1', commentOf(state, 'p2')));
    reject(state, { type: 'syncVote', actorId: 'p1' }, 'NOTHING_TO_DO', { connectedIds: paused });
    reject(state, { type: 'autoAct', actorId: 'p1', kind: 'vote' }, 'NOTHING_TO_DO', {
      connectedIds: paused,
    });
    const startedAt = state.vote?.stageStartedAt ?? 0;
    shiftClocks(state, 5000);
    expect(state.vote?.stageStartedAt).toBe(startedAt + 5000);
  });

  it('keeps the revealed comment and the ballot of a player who leaves', () => {
    let state = toEvaluation(voteGame(4, 14));
    const leaverComment = commentOf(state, 'p2');
    state = go(state, vote('p2', leaverComment));
    state = go(state, { type: 'leaveGame', actorId: 'p2' });
    expect(state.players.p2?.status).toBe('left');
    expect(state.submissions.p2?.commentIds).toEqual([leaverComment]);
    expect(state.hands.p2).toEqual([]);
    expect(state.vote?.ballots.p2).toBe(leaverComment);
    reject(state, vote('p2', leaverComment), 'NOT_A_VOTER');
    state = go(state, vote('p1', leaverComment));
    const done = step(state, vote('p3', commentOf(state, 'p3')), {});
    const after = done.state.vote ? go(done.state, vote('p4', commentOf(state, 'p4'))) : done.state;
    expect(after.lastRoundResult).toEqual({ winnerId: 'p2', commentInstanceId: leaverComment });
    expect(after.phase).toBe('TURN');
    expect(after.hands.p2).toEqual([]);
  });

  it('keeps a host-mode evaluation decidable after a submitter leaves', () => {
    let state = toEvaluation(voteGame(4, 15, 'host'));
    const leaverComment = commentOf(state, 'p3');
    state = go(state, { type: 'leaveGame', actorId: 'p3' });
    expect(state.phase).toBe('EVALUATION');
    expect(toPublicView(state).revealedEntries.some((entry) => entry.playerId === 'p3')).toBe(true);
    state = go(state, { type: 'chooseWinner', actorId: 'p1', commentInstanceId: leaverComment });
    expect(state.lastRoundResult?.winnerId).toBe('p3');
    expect(state.phase).toBe('TURN');
  });

  it('BUG-011: resolves the evaluation when the only submitter leaves', () => {
    for (const mode of ['host', 'vote'] as const) {
      // The first seed whose opening player is not the host, so the leaver is a guest.
      let start: GameState | null = null;
      for (let seed = 1; start === null && seed < 50; seed += 1) {
        const game = voteGame(4, seed, mode);
        if (game.turnPlayerId !== 'p1') start = game;
      }
      if (start === null) throw new Error('no seed with a guest opener');
      const submitter = start.turnPlayerId ?? '';
      const only = card(start, submitter, 'comment');
      let state = go(start, { type: 'playComment', actorId: submitter, instanceIds: [only] });
      let guard = 0;
      while (state.phase === 'TURN' && state.turnPlayerId !== null && guard < 6) {
        state = go(state, { type: 'connectionLapsed', actorId: state.turnPlayerId });
        guard += 1;
      }
      expect(state.phase).toBe('EVALUATION');

      state = go(state, { type: 'leaveGame', actorId: submitter });
      expect(state.phase).toBe('EVALUATION');
      expect(state.players[submitter]?.status).toBe('left');
      expect(candidateIds(state)).toEqual([only]);
      expect(state.vote ?? null).toBeNull();
      const clock = awaitedActions(state)[0];
      if (clock === undefined) throw new Error('no clock');
      expect(clock.durationMs).toBe(0);
      expect(autoActionFor(state, clock)).toBe('autoAct');

      const resolved = step(state, { type: 'autoAct', actorId: 'p1', kind: 'evaluation' });
      expect(resolved.events).toContainEqual({
        type: 'winnerChosen',
        winnerId: submitter,
        via: 'auto',
      });
      expect(resolved.state.phase).toBe('TURN');
      expect(resolved.state.lastRoundResult).toEqual({
        winnerId: submitter,
        commentInstanceId: only,
      });
      expect(resolved.state.players[resolved.state.turnPlayerId ?? '']?.status).toBe('active');
    }
  });

  it('clears an open vote when the game ends', () => {
    let state = toEvaluation(voteGame(3, 16));
    state = go(state, { type: 'leaveGame', actorId: 'p2' });
    state = go(state, { type: 'leaveGame', actorId: 'p3' });
    expect(state.phase).toBe('FINISHED');
    expect(state.vote).toBeNull();
    reject(state, vote('p1', 'x'), 'INVALID_PHASE');
  });

  it('rejects wrong phases, actors, comments and repeated ballots', () => {
    const turn = voteGame(3, 17);
    reject(turn, vote('p1', 'x'), 'INVALID_PHASE');
    const hosted = toEvaluation(voteGame(3, 17, 'host'));
    reject(hosted, vote('p2', commentOf(hosted, 'p1')), 'NOT_VOTING');
    let state = toEvaluation(voteGame(3, 18));
    reject(
      state,
      { type: 'chooseWinner', actorId: 'p1', commentInstanceId: commentOf(state, 'p2') },
      'VOTING_OPEN',
    );
    reject(state, vote('p2', 'not-a-comment'), 'INVALID_WINNER');
    reject(state, vote('p2', card(state, 'p2', 'comment')), 'INVALID_WINNER');
    reject(state, vote('ghost', commentOf(state, 'p2')), 'NOT_A_VOTER');
    reject(state, vote('p3', commentOf(state, 'p2')), 'NOT_A_VOTER', {
      voterIds: new Set(['p1', 'p2']),
    });
    state = go(state, { type: 'approveJoin', actorId: 'p1', playerId: 'late', nickname: 'Geç' });
    reject(state, vote('late', commentOf(state, 'p2')), 'NOT_A_VOTER');
    state = go(state, vote('p2', commentOf(state, 'p1')));
    reject(state, vote('p2', commentOf(state, 'p1')), 'ALREADY_VOTED');
    reject(state, vote('p2', commentOf(state, 'p3')), 'ALREADY_VOTED');
  });

  it('refuses a voting match with fewer than three players or in single-player', () => {
    const base = { ownerId: 'a', catalog: fullCatalog(), seed: 1, evaluationMode: 'vote' as const };
    const two = createGame(
      {
        ...base,
        players: [
          { id: 'a', nickname: 'Ada' },
          { id: 'b', nickname: 'Bora' },
        ],
      },
      { now: 0 },
    );
    expect(two.ok ? null : two.error.code).toBe('NOT_ENOUGH_VOTERS');
    const solo = createGame(
      {
        ...base,
        matchMode: 'single',
        players: [
          { id: 'a', nickname: 'Ada' },
          { id: 'b', nickname: 'Bot 1' },
          { id: 'c', nickname: 'Bot 2' },
        ],
      },
      { now: 0 },
    );
    expect(solo.ok ? null : solo.error.code).toBe('NOT_ENOUGH_VOTERS');
  });

  it('loads an older evaluation snapshot as host selection', () => {
    const state = toEvaluation(voteGame(3, 19, 'host'));
    const legacy = cloneState(state);
    delete legacy.settings.evaluationMode;
    delete legacy.settings.timers.voteMs;
    delete legacy.vote;
    delete legacy.lastVote;
    expect(awaitedActions(legacy)[0]?.kind).toBe('evaluation');
    const view = toPublicView(legacy);
    expect(view.evaluationMode).toBe('host');
    expect(view.vote).toBeNull();
    expect(view.lastVote).toBeNull();
    expect(toPrivateView(legacy, 'p1').allowedActions).toContain('chooseWinner');
    const picked = go(legacy, {
      type: 'chooseWinner',
      actorId: 'p1',
      commentInstanceId: commentOf(legacy, 'p2'),
    });
    expect(picked.phase).toBe('TURN');
    expect(picked.lastRoundResult?.winnerId).toBe('p2');
  });

  it('keeps every card and tweet through seeded voting games', () => {
    for (let seed = 30; seed < 36; seed += 1) {
      let state = voteGame(4, seed);
      for (let guard = 0; guard < 400 && state.phase !== 'FINISHED'; guard += 1) {
        const command = legalStep(state);
        if (command === null) break;
        state = go(state, command);
      }
      expect(state.round).toBeGreaterThan(1);
    }
  });
});
