import {
  MATCH_DECK_COMMENTS,
  SPECIAL_EFFECT_IDS,
  checkInvariants,
  createGame,
  validateCatalog,
  type GameState,
} from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from './index.js';

// Retired ids stay out of the catalog and are never reused, so stored analytics keep their meaning.
const RETIRED_TWEET_IDS: readonly string[] = ['tweet_074', 'tweet_137', 'tweet_142'];

const SUPPORTED_TAGS = ['absurd', 'economy', 'family', 'relationship', 'slang', 'work'] as const;

function match(seed: number, players = 2): GameState {
  const result = createGame(
    {
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${String(index + 1)}`,
        nickname: `Oyuncu ${String(index + 1)}`,
      })),
      ownerId: 'p1',
      catalog: loadCatalog(),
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

const EXPECTED_SPECIAL_COPIES: Record<string, number> = {
  attack_two: 6,
  attack_four: 2,
  shield: 5,
  block: 4,
  edit: 4,
  dm: 4,
  trend: 3,
  keyboard: 4,
  pin: 3,
  shadow: 3,
  retweet: 3,
  unfollow: 4,
  hacked: 2,
  note: 3,
  verified: 4,
  reverse: 3,
  flood: 3,
};

describe('content catalog', () => {
  const catalog = loadCatalog();

  it('passes engine validation', () => {
    expect(validateCatalog(catalog)).toBeNull();
  });

  it('holds 164 tweets, 558 comments (86 pictures), and 60 special copies', () => {
    expect(catalog.tweets).toHaveLength(164);
    expect(catalog.comments).toHaveLength(558);
    expect(catalog.comments.filter((card) => card.image !== undefined)).toHaveLength(86);
    const specialCopies = catalog.specials.reduce((sum, s) => sum + s.copyCount, 0);
    expect(specialCopies).toBe(60);
  });

  it('defines all 17 special cards with catalog copy counts', () => {
    expect(catalog.specials.map((s) => s.effectId).sort()).toEqual([...SPECIAL_EFFECT_IDS].sort());
    for (const special of catalog.specials) {
      expect(special.copyCount, special.id).toBe(EXPECTED_SPECIAL_COPIES[special.id]);
    }
  });

  it('keeps Viral oldu at most 2 copies', () => {
    const viral = catalog.specials.find((s) => s.effectId === 'attack_four');
    expect(viral?.copyCount).toBeLessThanOrEqual(2);
  });

  it('gives every tweet and comment a unique id and original text within its catalog', () => {
    const playable = [...catalog.tweets, ...catalog.comments];
    const ids = [...playable, ...catalog.specials].map((card) => card.id);
    const texts = playable.map((card) => card.text);
    expect(new Set(ids).size).toBe(ids.length);
    for (const list of [catalog.tweets, catalog.comments]) {
      const own = list.map((card) => card.text);
      expect(new Set(own).size).toBe(own.length);
    }
    expect(catalog.tweets.map((card) => card.id)).toEqual(
      Array.from(
        { length: 167 },
        (_, index) => `tweet_${String(index + 1).padStart(3, '0')}`,
      ).filter((id) => !RETIRED_TWEET_IDS.includes(id)),
    );
    expect(catalog.comments.map((card) => card.id)).toEqual(
      Array.from({ length: 558 }, (_, index) => `comment_${String(index + 1).padStart(3, '0')}`),
    );
    for (const text of texts) {
      expect(text.includes('[TEST]'), text).toBe(false);
    }
  });

  it('builds a 240-comment, 60-special match from the full catalog', () => {
    const first = match(1);
    const same = match(1);
    const rematch = match(9);
    const specialCopies = catalog.specials.reduce((sum, card) => sum + card.copyCount, 0);
    const comments = contentIds(first, 'comment');
    const known = new Set(catalog.comments.map((card) => card.id));
    expect(comments).toHaveLength(MATCH_DECK_COMMENTS);
    expect(new Set(comments).size).toBe(MATCH_DECK_COMMENTS);
    expect(comments.every((id) => known.has(id))).toBe(true);
    expect(contentIds(first, 'special')).toHaveLength(specialCopies);
    expect(comments.length / (comments.length + specialCopies)).toBeCloseTo(0.8);
    expect(specialCopies / (comments.length + specialCopies)).toBeCloseTo(0.2);
    expect(
      Object.values(first.tweets)
        .map((tweet) => tweet.contentId)
        .sort(),
    ).toEqual(catalog.tweets.map((tweet) => tweet.id).sort());
    expect(contentIds(first, 'comment')).toEqual(contentIds(same, 'comment'));
    expect(contentIds(first, 'comment')).not.toEqual(contentIds(rematch, 'comment'));
    for (const state of [first, rematch]) {
      for (const playerId of state.seatOrder) {
        const hand = state.hands[playerId] ?? [];
        expect(hand.filter((id) => state.cards[id]?.kind === 'comment')).toHaveLength(5);
        expect(hand.filter((id) => state.cards[id]?.kind === 'special')).toHaveLength(1);
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    const wide = match(3, 16);
    expect(checkInvariants(wide)).toEqual([]);
    expect(contentIds(wide, 'comment')).toHaveLength(MATCH_DECK_COMMENTS);
  });

  it('uses one supported tag on every tweet and comment', () => {
    for (const card of [...catalog.tweets, ...catalog.comments]) {
      expect(card.tags, card.id).toHaveLength(1);
      expect(SUPPORTED_TAGS, card.id).toContain(card.tags[0]);
      const extra = Object.keys(card).filter(
        (key) => !['id', 'tags', 'text', 'type'].includes(key),
      );
      const allowed = card.type === 'tweet' ? ['image', 'imageAlt', 'video'] : ['image'];
      expect(
        extra.every((key) => allowed.includes(key)),
        card.id,
      ).toBe(true);
    }
  });
});
