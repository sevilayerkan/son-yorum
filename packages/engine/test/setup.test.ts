import { describe, expect, it } from 'vitest';
import { createGame } from '../src/index.js';
import { buildCatalog, ctx, playerIds, startGame } from './helpers.js';

function create(count: number, catalog = buildCatalog(), seed = 1) {
  const ids = playerIds(count);
  return createGame(
    {
      players: ids.map((id) => ({ id, nickname: id })),
      ownerId: ids[0] ?? 'p1',
      catalog,
      seed,
    },
    ctx,
  );
}

describe('createGame', () => {
  it.each([2, 3, 16])('T01: deals 5 comments + 1 special to each of %i players', (count) => {
    const state = startGame(count);
    for (const id of state.seatOrder) {
      const hand = state.hands[id] ?? [];
      expect(hand.filter((c) => state.cards[c]?.kind === 'comment')).toHaveLength(5);
      expect(hand.filter((c) => state.cards[c]?.kind === 'special')).toHaveLength(1);
    }
    const dealt = state.seatOrder.flatMap((id) => state.hands[id] ?? []);
    expect(new Set(dealt).size).toBe(count * 6);
  });

  it('starts round 1 in SPECIAL_TURNS with a tweet open and the first player to act', () => {
    const state = startGame(3);
    expect(state.phase).toBe('SPECIAL_TURNS');
    expect(state.round).toBe(1);
    expect(state.currentTweetId).not.toBeNull();
    expect(state.specialTurn.currentPlayerId).toBe('p1');
    expect(state.version).toBe(1);
  });

  it('puts remaining comments and specials into one mixed draw pile', () => {
    const state = startGame(3);
    const kinds = new Set(state.drawPile.map((id) => state.cards[id]?.kind));
    expect(kinds).toEqual(new Set(['comment', 'special']));
    expect(state.drawPile).toHaveLength(120 + 20 - 3 * 6);
  });

  it.each([1, 17])('T02: rejects %i players', (count) => {
    const result = create(count, buildCatalog({ comments: 200, specials: 30 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_PLAYER_COUNT');
  });

  it('is deterministic for the same seed and differs for another seed', () => {
    const a = create(3, buildCatalog(), 7);
    const b = create(3, buildCatalog(), 7);
    const c = create(3, buildCatalog(), 8);
    expect(a).toEqual(b);
    if (!a.ok || !c.ok) throw new Error('setup failed');
    expect(a.state.hands).not.toEqual(c.state.hands);
  });

  it('rejects content that cannot cover the initial deal', () => {
    const result = create(4, buildCatalog({ comments: 19, specials: 4 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INSUFFICIENT_CONTENT');
  });

  it('rejects invalid content', () => {
    const catalog = buildCatalog();
    const duplicate = catalog.comments[0];
    if (duplicate) catalog.comments.push({ ...duplicate });
    const result = create(3, catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_CONTENT');
  });

  it('rejects duplicate player ids and an owner who is not a player', () => {
    const catalog = buildCatalog();
    const duplicate = createGame(
      {
        players: [
          { id: 'a', nickname: 'A' },
          { id: 'a', nickname: 'B' },
        ],
        ownerId: 'a',
        catalog,
        seed: 1,
      },
      ctx,
    );
    expect(duplicate.ok).toBe(false);
    const strangerOwner = createGame(
      {
        players: [
          { id: 'a', nickname: 'A' },
          { id: 'b', nickname: 'B' },
        ],
        ownerId: 'x',
        catalog,
        seed: 1,
      },
      ctx,
    );
    expect(strangerOwner.ok).toBe(false);
  });

  it('defaults every timer to unlimited (null) and accepts overrides', () => {
    expect(startGame(2).settings.timers).toEqual({
      specialTurnMs: null,
      selectionMs: null,
      attackResponseMs: null,
      discussionMs: null,
    });
    const ids = playerIds(2);
    const result = createGame(
      {
        players: ids.map((id) => ({ id, nickname: id })),
        ownerId: 'p1',
        catalog: buildCatalog(),
        seed: 1,
        timers: { selectionMs: 60_000 },
      },
      ctx,
    );
    if (!result.ok) throw new Error('setup failed');
    expect(result.state.settings.timers.selectionMs).toBe(60_000);
    expect(result.state.settings.timers.specialTurnMs).toBeNull();
  });
});
