import { SPECIAL_EFFECT_IDS, validateCatalog } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from './index.js';

const SUPPORTED_TAGS = ['absurd', 'economy', 'family', 'relationship', 'slang', 'work'] as const;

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

  it('matches the playable deck: 100 tweets, 240 comments, 60 specials', () => {
    expect(catalog.tweets).toHaveLength(100);
    expect(catalog.comments).toHaveLength(240);
    const specialCopies = catalog.specials.reduce((sum, s) => sum + s.copyCount, 0);
    expect(specialCopies).toBe(60);
    expect(catalog.comments.length + specialCopies).toBe(300);
    expect(catalog.comments.length / 300).toBeCloseTo(0.8);
    expect(specialCopies / 300).toBeCloseTo(0.2);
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

  it('gives every tweet and comment a unique id and original text', () => {
    const playable = [...catalog.tweets, ...catalog.comments];
    const ids = [...playable, ...catalog.specials].map((card) => card.id);
    const texts = playable.map((card) => card.text);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(texts).size).toBe(texts.length);
    expect(catalog.tweets.map((card) => card.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => `tweet_${String(index + 1).padStart(3, '0')}`),
    );
    expect(catalog.comments.map((card) => card.id)).toEqual(
      Array.from({ length: 240 }, (_, index) => `comment_${String(index + 1).padStart(3, '0')}`),
    );
    for (const text of texts) {
      expect(text.includes('[TEST]'), text).toBe(false);
    }
  });

  it('uses one supported tag on every tweet and comment', () => {
    for (const card of [...catalog.tweets, ...catalog.comments]) {
      expect(card.tags, card.id).toHaveLength(1);
      expect(SUPPORTED_TAGS, card.id).toContain(card.tags[0]);
      expect(Object.keys(card).sort()).toEqual(['id', 'tags', 'text', 'type']);
    }
  });
});
