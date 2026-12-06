import { describe, expect, it } from 'vitest';
import { cloneState, toPublicView, type GameState } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  expectRejected,
  firstComment,
  passAllSpecials,
  playToDiscussion,
  startGame,
} from './helpers.js';

/** Leaves the player holding only a single comment; the rest goes to the discard pile. */
function withSingleComment(state: GameState, playerId: string): GameState {
  const next = cloneState(state);
  const keep = firstComment(next, playerId);
  const hand = next.hands[playerId] ?? [];
  next.discardPile.push(...hand.filter((id) => id !== keep));
  next.hands[playerId] = [keep];
  return next;
}

describe('3-player basic game', () => {
  it('plays several rounds: each winner sheds a card, losers stay level', () => {
    let state = startGame(3);
    const winners = ['p1', 'p2', 'p3', 'p1', 'p2'];
    for (const winnerId of winners) {
      state = apply(playToDiscussion(state), { type: 'chooseWinner', actorId: 'p1', winnerId });
      state = apply(state, { type: 'nextRound', actorId: 'p1' });
    }
    expect(state.round).toBe(6);
    expect(state.hands.p1).toHaveLength(4);
    expect(state.hands.p2).toHaveLength(4);
    expect(state.hands.p3).toHaveLength(5);
    expect(state.roundStarterId).toBe('p3');
    expect(state.turn.currentPlayerId).toBeNull();
  });
});

describe('ranking and game end', () => {
  it('a winner who empties the hand takes rank 1 and becomes a spectator', () => {
    const state = playToDiscussion(withSingleComment(startGame(3), 'p2'));
    const { state: next, events } = applyWithEvents(state, {
      type: 'chooseWinner',
      actorId: 'p1',
      winnerId: 'p2',
    });
    expect(next.players.p2).toMatchObject({ status: 'finished', rank: 1 });
    expect(next.rankings).toEqual(['p2']);
    expect(events).toContainEqual({ type: 'playerFinished', playerId: 'p2', rank: 1 });
    expect(next.phase).toBe('ROUND_END');

    const round2 = passAllSpecials(apply(next, { type: 'nextRound', actorId: 'p1' }));
    expect(Object.keys(round2.selections).sort()).toEqual(['p1', 'p3']);
  });

  it('finished players are skipped in special turns and as round starter', () => {
    let state = playToDiscussion(withSingleComment(startGame(3), 'p2'));
    state = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' });
    state = apply(state, { type: 'nextRound', actorId: 'p1' });
    expect(state.roundStarterId).toBe('p3');
    expect(state.turn.currentPlayerId).toBeNull();
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.phase).toBe('SPECIAL_TURNS');
    expectRejected(state, { type: 'passSpecial', actorId: 'p2' }, 'PLAYER_NOT_ACTIVE');
  });

  it('T15: the game ends when one active player remains, with full rankings', () => {
    const state = playToDiscussion(withSingleComment(startGame(2), 'p2'));
    const { state: next, events } = applyWithEvents(state, {
      type: 'chooseWinner',
      actorId: 'p1',
      winnerId: 'p2',
    });
    expect(next.phase).toBe('FINISHED');
    expect(next.rankings).toEqual(['p2', 'p1']);
    expect(next.players.p1?.rank).toBe(2);
    expect(events).toContainEqual({ type: 'gameFinished', rankings: ['p2', 'p1'] });
    expect(toPublicView(next).rankings).toEqual(['p2', 'p1']);
    expectRejected(next, { type: 'nextRound', actorId: 'p1' }, 'INVALID_PHASE');
  });

  it('T16: a finished owner still manages the round but cannot play', () => {
    let state = playToDiscussion(withSingleComment(startGame(3), 'p1'));
    state = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    expect(state.players.p1?.status).toBe('finished');
    state = apply(state, { type: 'nextRound', actorId: 'p1' });
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'PLAYER_NOT_ACTIVE');
    state = passAllSpecials(state);
    expectRejected(state, { type: 'passComment', actorId: 'p1' }, 'PLAYER_NOT_ACTIVE');
    state = apply(state, { type: 'passComment', actorId: 'p2' });
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p3',
      instanceIds: [firstComment(state, 'p3')],
    });
    state = apply(state, { type: 'lockComment', actorId: 'p3' });
    state = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p3' });
    expect(state.phase).toBe('ROUND_END');
  });
});
