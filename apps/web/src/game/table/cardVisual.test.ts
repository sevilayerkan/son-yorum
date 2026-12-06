import { SPECIAL_EFFECT_IDS } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { CARD_BLURB, cardFamily, cardMarkId, FAMILY_LABEL } from './cardVisual.js';

describe('card faces', () => {
  it('gives every special a category label and a distinct mark', () => {
    const marks = SPECIAL_EFFECT_IDS.map((id) => cardMarkId('special', id));
    expect(new Set(marks).size).toBe(SPECIAL_EFFECT_IDS.length);
    for (const id of SPECIAL_EFFECT_IDS) {
      const family = cardFamily('special', id);
      expect(FAMILY_LABEL[family].length).toBeGreaterThan(1);
    }
    expect(cardFamily('special', 'attack_two')).toBe('attack');
    expect(cardFamily('special', 'attack_four')).toBe('attack');
    expect(cardFamily('special', 'shield')).toBe('defense');
    expect(cardFamily('special', 'verified')).toBe('defense');
    expect(cardFamily('special', 'trend')).toBe('utility');
    expect(cardFamily('comment')).toBe('comment');
    expect(cardMarkId('comment')).toBe('comment');
    expect(FAMILY_LABEL.comment).toBe('Yorum');
    expect(FAMILY_LABEL.attack).not.toBe(FAMILY_LABEL.defense);
    for (const id of SPECIAL_EFFECT_IDS) {
      expect(CARD_BLURB[id].length).toBeGreaterThan(3);
    }
  });
});
