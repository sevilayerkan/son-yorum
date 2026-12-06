import { describe, expect, it } from 'vitest';
import { cloneState } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  buildCatalog,
  expectRejected,
  handSize,
  lockFirstComment,
  passAllSpecials,
  playToDiscussion,
  startGame,
} from './helpers.js';

describe('round resolution', () => {
  it('T05: winner loses the played card; losers replace theirs', () => {
    const state = playToDiscussion(startGame(3));
    const played = Object.values(state.table).flatMap((entry) => entry.commentIds);
    const next = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' });
    expect(handSize(next, 'p2')).toBe(5);
    expect(handSize(next, 'p1')).toBe(6);
    expect(handSize(next, 'p3')).toBe(6);
    expect(next.discardPile).toEqual(expect.arrayContaining(played));
    expect(next.phase).toBe('ROUND_END');
    expect(next.lastRoundResult).toEqual({ winnerId: 'p2' });
  });

  it('T06: no winner replaces every played comment', () => {
    const state = playToDiscussion(startGame(3));
    const next = apply(state, { type: 'skipWinner', actorId: 'p1' });
    for (const id of ['p1', 'p2', 'p3']) expect(handSize(next, id)).toBe(6);
    expect(next.lastRoundResult).toEqual({ winnerId: null });
  });

  it('players who passed neither lose nor draw', () => {
    let state = passAllSpecials(startGame(3));
    state = lockFirstComment(state, 'p1');
    state = apply(state, { type: 'passComment', actorId: 'p2' });
    state = lockFirstComment(state, 'p3');
    const next = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    expect(handSize(next, 'p2')).toBe(6);
    expect(handSize(next, 'p3')).toBe(6);
    expect(handSize(next, 'p1')).toBe(5);
  });

  it('T03: only the owner can choose, skip or start the next round', () => {
    const state = playToDiscussion(startGame(3));
    expectRejected(state, { type: 'chooseWinner', actorId: 'p2', winnerId: 'p2' }, 'NOT_OWNER');
    expectRejected(state, { type: 'skipWinner', actorId: 'p3' }, 'NOT_OWNER');
    const ended = apply(state, { type: 'skipWinner', actorId: 'p1' });
    expectRejected(ended, { type: 'nextRound', actorId: 'p2' }, 'NOT_OWNER');
  });

  it('rejects a winner without a revealed comment', () => {
    let state = passAllSpecials(startGame(3));
    state = lockFirstComment(state, 'p1');
    state = apply(state, { type: 'passComment', actorId: 'p2' });
    state = lockFirstComment(state, 'p3');
    expectRejected(
      state,
      { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' },
      'INVALID_WINNER',
    );
    expectRejected(
      state,
      { type: 'chooseWinner', actorId: 'p1', winnerId: 'constructor' },
      'INVALID_WINNER',
    );
  });

  it('rejects owner commands in the wrong phase', () => {
    const state = startGame(3);
    expectRejected(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' }, 'INVALID_PHASE');
    expectRejected(state, { type: 'nextRound', actorId: 'p1' }, 'INVALID_PHASE');
  });

  it('T33: draws what it can, forgives the rest and never redraws cards being resolved', () => {
    const state = playToDiscussion(
      startGame(3, { catalog: buildCatalog({ comments: 15, specials: 3 }) }),
    );
    const { state: next, events } = applyWithEvents(state, {
      type: 'chooseWinner',
      actorId: 'p1',
      winnerId: 'p1',
    });
    expect(events).toContainEqual({
      type: 'drawShortfall',
      playerId: 'p2',
      requested: 1,
      drawn: 0,
    });
    expect(events).toContainEqual({
      type: 'drawShortfall',
      playerId: 'p3',
      requested: 1,
      drawn: 0,
    });
    expect(handSize(next, 'p2')).toBe(5);
    expect(next.discardPile).toHaveLength(3);
  });

  it('T20: reshuffles the discard pile when the draw pile runs out', () => {
    const base = playToDiscussion(startGame(3));
    const state = cloneState(base);
    state.discardPile.push(...state.drawPile.splice(0, state.drawPile.length - 1));
    const { state: next, events } = applyWithEvents(state, { type: 'skipWinner', actorId: 'p1' });
    expect(events.some((e) => e.type === 'discardReshuffled')).toBe(true);
    for (const id of ['p1', 'p2', 'p3']) expect(handSize(next, id)).toBe(6);
  });
});

describe('next round', () => {
  it('rotates the starter, opens a new tweet and resets round state', () => {
    let state = playToDiscussion(startGame(3));
    state = apply(state, { type: 'skipWinner', actorId: 'p1' });
    const previousTweet = state.currentTweetId;
    state = apply(state, { type: 'nextRound', actorId: 'p1' });
    expect(state.round).toBe(2);
    expect(state.phase).toBe('SPECIAL_TURNS');
    expect(state.roundStarterId).toBe('p2');
    expect(state.turn.currentPlayerId).toBeNull();
    expect(state.currentTweetId).not.toBe(previousTweet);
    expect(state.usedTweets).toContain(previousTweet);
    expect(state.voluntaryDrawUsedBy).toEqual([]);
    expect(Object.keys(state.selections).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(state.selections.p1).toMatchObject({ commentIds: [], locked: false, passed: false });
  });

  it('T32: reshuffles used tweets when the tweet deck runs out without repeating at once', () => {
    let state = startGame(3, { catalog: buildCatalog({ tweets: 2 }) });
    const seen: (string | null)[] = [state.currentTweetId];
    for (let round = 0; round < 4; round++) {
      state = apply(playToDiscussion(state), { type: 'skipWinner', actorId: 'p1' });
      state = apply(state, { type: 'nextRound', actorId: 'p1' });
      seen.push(state.currentTweetId);
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });
});
