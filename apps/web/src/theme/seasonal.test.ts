import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../game/table/prefs';
import {
  applySeasonal,
  parseSeasonal,
  readSeasonal,
  SEASONAL_STORAGE_KEY,
  writeSeasonal,
} from './seasonal';

function memory(
  initial: Record<string, string> = {},
): PrefStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem(key) {
      return data[key] ?? null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}

describe('seasonal preferences', () => {
  it('defaults to off and ignores malformed values', () => {
    expect(parseSeasonal(null)).toEqual({ snow: false, lights: false, decor: false });
    expect(parseSeasonal('nope')).toEqual({ snow: false, lights: false, decor: false });
    expect(parseSeasonal('{"snow":1,"lights":"yes"}')).toEqual({
      snow: false,
      lights: false,
      decor: false,
    });
    expect(readSeasonal(null)).toEqual({ snow: false, lights: false, decor: false });
  });

  it('stores the three flags without touching the theme', () => {
    const store = memory({ 'son-yorum:theme': 'retro', 'son-yorum:sound': 'on' });
    writeSeasonal(store, { snow: true, lights: false, decor: true });
    expect(store.data[SEASONAL_STORAGE_KEY]).toBe('{"snow":true,"lights":false,"decor":true}');
    expect(store.data['son-yorum:theme']).toBe('retro');
    expect(store.data['son-yorum:sound']).toBe('on');
    expect(readSeasonal(store)).toEqual({ snow: true, lights: false, decor: true });
    writeSeasonal(null, { snow: true, lights: true, decor: true });
    expect(readSeasonal(store).lights).toBe(false);
  });

  it('applies decoration flags independently of the theme attribute', () => {
    const root = {
      dataset: { theme: 'midnight', snow: 'off', lights: 'off', decor: 'off' },
    };
    applySeasonal(root, { snow: true, lights: true, decor: false });
    expect(root.dataset).toEqual({ theme: 'midnight', snow: 'on', lights: 'on', decor: 'off' });
    applySeasonal(root, { snow: false, lights: false, decor: true });
    expect(root.dataset.theme).toBe('midnight');
    expect(root.dataset.decor).toBe('on');
    expect(root.dataset.snow).toBe('off');
  });
});
