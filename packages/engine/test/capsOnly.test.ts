import { describe, expect, it } from 'vitest';
import {
  CAPS_ONLY_MIN,
  checkInvariants,
  createGame,
  MATCH_DECK_COMMENTS,
  SPECIAL_EFFECT_IDS,
  type ContentCatalog,
  type GameState,
} from '../src/index.js';

function catalog(pictures: number): ContentCatalog {
  return {
    tweets: [1, 2, 3].map((n) => ({
      id: `t${String(n)}`,
      type: 'tweet',
      text: `t${String(n)}`,
      tags: [],
    })),
    comments: [
      ...Array.from({ length: pictures }, (_, n) => ({
        id: `caps${String(n)}`,
        type: 'comment' as const,
        text: `caps ${String(n)}`,
        tags: [],
        image: `caps-${String(n)}.webp`,
      })),
      ...Array.from({ length: 250 }, (_, n) => ({
        id: `text${String(n)}`,
        type: 'comment' as const,
        text: `text ${String(n)}`,
        tags: [],
      })),
    ],
    specials: SPECIAL_EFFECT_IDS.map((effectId) => ({
      id: effectId,
      type: 'special',
      text: effectId,
      tags: [],
      effectId,
      copyCount: 2,
    })),
  };
}

function start(pictures: number, players: number, seed: number, startingComments = 8) {
  return createGame(
    {
      players: Array.from({ length: players }, (_, n) => ({
        id: `p${String(n)}`,
        nickname: `P${String(n)}`,
      })),
      ownerId: 'p0',
      catalog: catalog(pictures),
      seed,
      startingComments,
      capsOnly: true,
    },
    { now: 0 },
  );
}

function counts(state: GameState): Map<string, number> {
  const result = new Map<string, number>();
  for (const card of Object.values(state.cards)) {
    if (card.kind === 'comment') result.set(card.contentId, (result.get(card.contentId) ?? 0) + 1);
  }
  return result;
}

describe('caps-only match', () => {
  it.each([CAPS_ONLY_MIN, 37, 250])(
    'fills the deck evenly from %i pictures, with no repeat in a starting hand',
    (pictures) => {
      for (const seed of [1, 2, 3, 4, 5]) {
        const result = start(pictures, 16, seed);
        if (!result.ok) throw new Error(result.error.code);
        const copies = counts(result.state);
        const values = [...copies.values()];
        expect([...copies.keys()].every((id) => id.startsWith('caps'))).toBe(true);
        expect(values.reduce((sum, n) => sum + n, 0)).toBe(MATCH_DECK_COMMENTS);
        expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
        for (const hand of Object.values(result.state.hands)) {
          const dealt = hand
            .map((id) => result.state.cards[id])
            .filter((card) => card?.kind === 'comment')
            .map((card) => card?.contentId);
          expect(dealt).toHaveLength(8);
          expect(new Set(dealt).size).toBe(8);
        }
        expect(checkInvariants(result.state)).toEqual([]);
      }
    },
  );

  it('refuses a deck with too few pictures', () => {
    expect(start(CAPS_ONLY_MIN - 1, 2, 1)).toMatchObject({
      ok: false,
      error: { code: 'INSUFFICIENT_CONTENT' },
    });
  });

  it('is deterministic for one seed', () => {
    expect(start(40, 4, 9)).toEqual(start(40, 4, 9));
  });
});
