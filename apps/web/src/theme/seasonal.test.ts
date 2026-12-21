import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../game/table/prefs';
import {
  applySeasonal,
  parseSeasonal,
  readSeasonal,
  SEASONAL_DEFAULTS,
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
  it('defaults to on and ignores malformed values (BUG-003)', () => {
    const on = { snow: true, lights: true, decor: true };
    expect(parseSeasonal(null)).toEqual(on);
    expect(parseSeasonal('')).toEqual(on);
    expect(parseSeasonal('nope')).toEqual(on);
    expect(parseSeasonal('null')).toEqual(on);
    expect(parseSeasonal('{"snow":1,"lights":"yes"}')).toEqual(on);
    expect(readSeasonal(null)).toEqual(on);
    expect(readSeasonal(memory())).toEqual(on);
    expect(SEASONAL_DEFAULTS).toEqual(on);
  });

  it('respects a saved choice to turn decorations off', () => {
    expect(parseSeasonal('{"snow":false,"lights":false,"decor":false}')).toEqual({
      snow: false,
      lights: false,
      decor: false,
    });
    expect(parseSeasonal('{"snow":false}')).toEqual({ snow: false, lights: true, decor: true });
    const store = memory();
    writeSeasonal(store, { snow: false, lights: true, decor: false });
    expect(readSeasonal(store)).toEqual({ snow: false, lights: true, decor: false });
    const broken: PrefStorage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(readSeasonal(broken)).toEqual({ snow: true, lights: true, decor: true });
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

  it('boots decorations on unless saved off, and freezes motion when reduced', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const match = /<script>([\s\S]*?)<\/script>/.exec(html);
    if (match?.[1] === undefined) throw new Error('boot script missing');
    const body = match[1];
    function boot(saved: string | null, reduce: boolean): Record<string, string> {
      const attrs: Record<string, string> = {};
      const storage = {
        getItem: (key: string) => (key === SEASONAL_STORAGE_KEY ? saved : null),
        setItem: () => undefined,
      };
      const doc = {
        documentElement: {
          setAttribute: (name: string, value: string) => {
            attrs[name] = value;
          },
        },
      };
      const win = { matchMedia: () => ({ matches: reduce }) };
      runInNewContext(body, { localStorage: storage, document: doc, window: win });
      return attrs;
    }
    expect(boot(null, false)).toMatchObject({
      'data-snow': 'on',
      'data-lights': 'on',
      'data-decor': 'on',
      'data-motion': 'on',
    });
    expect(boot('{"snow":false,"lights":false,"decor":false}', false)).toMatchObject({
      'data-snow': 'off',
      'data-lights': 'off',
      'data-decor': 'off',
    });
    expect(boot(null, true)).toMatchObject({ 'data-snow': 'on', 'data-motion': 'off' });
  });
});
