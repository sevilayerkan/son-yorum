import { describe, expect, it } from 'vitest';
import {
  MATCH_DECK_COMMENTS,
  checkInvariants,
  cloneState,
  createGame,
  type ContentCatalog,
  type GameState,
} from '../src/index.js';
import { fullCatalog } from './helpers.js';

function catalogWithComments(count: number): ContentCatalog {
  const catalog = fullCatalog();
  return {
    ...catalog,
    comments: Array.from({ length: count }, (_, index) => ({
      id: `comment-${String(index).padStart(3, '0')}`,
      type: 'comment' as const,
      text: `Yorum ${String(index)}`,
      tags: index % 2 === 0 ? ['work'] : ['slang'],
    })),
  };
}

function play(catalog: ContentCatalog, players: number, seed: number): GameState {
  const result = createGame(
    {
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${String(index + 1)}`,
        nickname: `Oyuncu ${String(index + 1)}`,
      })),
      ownerId: 'p1',
      catalog,
      seed,
    },
    { now: 0 },
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

function contentIds(state: GameState, kind: 'comment' | 'special'): string[] {
  return Object.values(state.cards)
    .filter((card) => card.kind === kind)
    .map((card) => card.contentId)
    .sort();
}

describe('match deck sampling', () => {
  const wide = catalogWithComments(250);

  it('samples 240 unique comments and keeps the full tweet and special catalogs', () => {
    const state = play(wide, 2, 1);
    const comments = contentIds(state, 'comment');
    const specials = contentIds(state, 'special');
    const catalogCommentIds = new Set(wide.comments.map((card) => card.id));
    expect(comments).toHaveLength(MATCH_DECK_COMMENTS);
    expect(new Set(comments).size).toBe(MATCH_DECK_COMMENTS);
    expect(comments.every((id) => catalogCommentIds.has(id))).toBe(true);
    expect(
      Object.values(state.tweets)
        .map((tweet) => tweet.contentId)
        .sort(),
    ).toEqual(wide.tweets.map((tweet) => tweet.id).sort());
    expect(specials).toHaveLength(wide.specials.reduce((sum, card) => sum + card.copyCount, 0));
    expect(Object.keys(state.cards)).toHaveLength(comments.length + specials.length);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('deals five comments and one special, and conserves every card', () => {
    const state = play(wide, 16, 4);
    for (const playerId of state.seatOrder) {
      const hand = state.hands[playerId] ?? [];
      const kinds = hand.map((id) => state.cards[id]?.kind);
      expect(kinds.filter((kind) => kind === 'comment')).toHaveLength(5);
      expect(kinds.filter((kind) => kind === 'special')).toHaveLength(1);
    }
    expect(checkInvariants(state)).toEqual([]);
    expect(new Set(Object.keys(state.cards)).size).toBe(Object.keys(state.cards).length);
  });

  it('repeats the sample for the same seed and draws a fresh sample for a rematch seed', () => {
    const first = play(wide, 3, 11);
    const repeat = play(wide, 3, 11);
    const rematch = play(wide, 3, 29);
    const saved = cloneState(first);
    expect(contentIds(first, 'comment')).toEqual(contentIds(repeat, 'comment'));
    expect(first.hands).toEqual(repeat.hands);
    expect(contentIds(first, 'comment')).not.toEqual(contentIds(rematch, 'comment'));
    expect(first).toEqual(saved);
    expect(checkInvariants(rematch)).toEqual([]);
  });

  it('uses every comment when the catalog is not larger than a match', () => {
    const catalog = fullCatalog();
    const state = play(catalog, 2, 1);
    expect(contentIds(state, 'comment')).toEqual(catalog.comments.map((card) => card.id).sort());
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not reorder the catalog or rewrite an existing match', () => {
    const order = wide.comments.map((card) => card.id);
    const existing = play(wide, 2, 5);
    const before = cloneState(existing);
    play(wide, 2, 6);
    expect(wide.comments.map((card) => card.id)).toEqual(order);
    expect(existing).toEqual(before);
  });
});
