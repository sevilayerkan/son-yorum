import { loadCatalog } from '@son-yorum/content';
import { MATCH_DECK_COMMENTS, type ContentCatalog } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { cardPoolStats } from './poolStats';

describe('card pool statistics', () => {
  it('derives every count from the shipped catalog', () => {
    const catalog = loadCatalog();
    const stats = cardPoolStats(catalog);
    const copies = catalog.specials.reduce((sum, card) => sum + card.copyCount, 0);
    expect(stats.tweets).toBe(catalog.tweets.length);
    expect(stats.comments).toBe(catalog.comments.length);
    expect(stats.specialCopies).toBe(copies);
    expect(stats.specialTypes).toBe(new Set(catalog.specials.map((s) => s.effectId)).size);
    expect(stats.total).toBe(catalog.tweets.length + catalog.comments.length + copies);
    expect(stats.matchComments).toBe(MATCH_DECK_COMMENTS);
    expect(stats.matchDeck).toBe(MATCH_DECK_COMMENTS + copies);
  });

  it('follows catalog changes without fixed numbers', () => {
    const catalog = loadCatalog();
    const smaller: ContentCatalog = {
      tweets: catalog.tweets.slice(0, 3),
      comments: catalog.comments.slice(0, 10),
      specials: catalog.specials.slice(0, 2),
    };
    const stats = cardPoolStats(smaller);
    const copies = smaller.specials.reduce((sum, card) => sum + card.copyCount, 0);
    expect(stats).toMatchObject({
      tweets: 3,
      comments: 10,
      specialCopies: copies,
      specialTypes: 2,
      total: 13 + copies,
      matchComments: 10,
      matchDeck: 10 + copies,
    });
  });
});
