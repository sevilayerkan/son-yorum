import { describe, expect, it } from 'vitest';
import { cardMatchesFilter, catalogCategoryLabel, catalogKinds } from './catalogFilter';

describe('card catalog filters', () => {
  it('keeps Linç and Viral oldu in both hamle and reaksiyon', () => {
    for (const id of ['attack_two', 'attack_four'] as const) {
      expect(catalogKinds(id)).toEqual(['action', 'reaction']);
      expect(cardMatchesFilter(id, 'action')).toBe(true);
      expect(cardMatchesFilter(id, 'reaction')).toBe(true);
      expect(cardMatchesFilter(id, 'support')).toBe(false);
      expect(catalogCategoryLabel(id)).toBe('Hamle · Reaksiyon');
    }
  });

  it('keeps Retweet dynamic and the other groups separate', () => {
    expect(catalogKinds('retweet')).toEqual(['dynamic']);
    expect(catalogCategoryLabel('retweet')).toBe('Dinamik');
    expect(cardMatchesFilter('retweet', 'action')).toBe(false);
    expect(catalogKinds('shield')).toEqual(['reaction']);
    expect(catalogKinds('verified')).toEqual(['action', 'reaction']);
    expect(catalogKinds('flood')).toEqual(['support']);
    expect(catalogKinds('block')).toEqual(['action']);
    expect(cardMatchesFilter('keyboard', 'all')).toBe(true);
    expect(cardMatchesFilter('pin', 'support')).toBe(true);
    expect(cardMatchesFilter('edit', 'dynamic')).toBe(false);
  });
});
