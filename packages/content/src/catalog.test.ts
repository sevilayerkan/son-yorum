import { SPECIAL_EFFECT_IDS, validateCatalog } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from './index.js';

const EXPECTED_SPECIAL_COPIES: Record<string, number> = {
  attack_two: 8,
  attack_four: 2,
  shield: 8,
  block: 4,
  edit: 4,
  dm: 3,
  trend: 3,
  keyboard: 4,
  pin: 3,
  shadow: 4,
  retweet: 3,
  unfollow: 4,
  hacked: 2,
  note: 4,
  verified: 4,
  reverse: 3,
  flood: 3,
};

describe('content catalog', () => {
  const catalog = loadCatalog();

  it('passes engine validation', () => {
    expect(validateCatalog(catalog)).toBeNull();
  });

  it('matches CARD_CATALOG counts: 100 tweets, 240 comments, 66 specials', () => {
    expect(catalog.tweets).toHaveLength(100);
    expect(catalog.comments).toHaveLength(240);
    const specialCopies = catalog.specials.reduce((sum, s) => sum + s.copyCount, 0);
    expect(specialCopies).toBe(66);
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

  it('marks every placeholder text as TEST', () => {
    for (const card of [...catalog.tweets, ...catalog.comments]) {
      expect(card.text.startsWith('[TEST]'), card.id).toBe(true);
    }
  });
});
