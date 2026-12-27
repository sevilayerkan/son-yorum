import { describe, expect, it } from 'vitest';
import { splitEmoji } from './emojiParts.js';

describe('splitEmoji', () => {
  it('leaves plain text as one part', () => {
    expect(splitEmoji('Konum at geliyorum')).toEqual([
      { text: 'Konum at geliyorum', emoji: false },
    ]);
  });

  it('keeps a skin-toned emoji in one part between words', () => {
    expect(splitEmoji('KİBİR 🤝🏾 biz')).toEqual([
      { text: 'KİBİR ', emoji: false },
      { text: '🤝🏾', emoji: true },
      { text: ' biz', emoji: false },
    ]);
  });

  it('keeps ZWJ sequences and flags whole', () => {
    expect(splitEmoji('👨‍👩‍👧🇹🇷')).toEqual([
      { text: '👨‍👩‍👧', emoji: true },
      { text: '🇹🇷', emoji: true },
    ]);
  });

  it('does not treat digits or Turkish letters as emoji', () => {
    expect(splitEmoji('36.521 TL # çğış').every((part) => !part.emoji)).toBe(true);
  });
});
