import { MATCH_DECK_COMMENTS, validateCatalog } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from './index.js';

const SUPPORTED_TAGS = ['absurd', 'economy', 'family', 'relationship', 'slang', 'work'];

describe('English deck', () => {
  const english = loadCatalog('en');
  const turkish = loadCatalog('tr');

  it('is valid and large enough for a match without repeating a comment', () => {
    expect(validateCatalog(english)).toEqual(validateCatalog(turkish));
    expect(new Set(english.comments.map((card) => card.text.toLowerCase())).size).toBe(
      english.comments.length,
    );
    expect(english.comments.length).toBeGreaterThanOrEqual(MATCH_DECK_COMMENTS);
    expect(new Set(english.tweets.map((card) => card.text)).size).toBe(english.tweets.length);
  });

  it('never shares a tweet or comment id with the Turkish deck', () => {
    const ids = [turkish, english].flatMap((deck) =>
      [...deck.tweets, ...deck.comments].map((card) => card.id),
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const card of [...english.tweets, ...english.comments]) expect(card.id).toMatch(/^en_/);
  });

  it('uses the same special cards and supported tags, in English letters', () => {
    expect(english.specials).toEqual(turkish.specials);
    for (const card of [...english.tweets, ...english.comments]) {
      expect(card.text, card.id).not.toMatch(/[çğışöüÇĞİŞÖÜ]/);
      for (const tag of card.tags) expect(SUPPORTED_TAGS).toContain(tag);
    }
  });
});
