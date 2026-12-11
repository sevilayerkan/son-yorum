import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../game/table/prefs';
import {
  applySeason,
  applyTheme,
  DEFAULT_THEME,
  parseTheme,
  readTheme,
  THEME_IDS,
  THEME_STORAGE_KEY,
  THEMES,
  writeTheme,
  type ThemeSurface,
} from './themes';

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

function surface(theme = 'midnight'): ThemeSurface {
  return { dataset: { theme } };
}

describe('theme preference', () => {
  it('defaults to midnight and ignores unknown values', () => {
    expect(DEFAULT_THEME).toBe('midnight');
    expect(THEME_IDS).toEqual([
      'midnight',
      'emerald',
      'social',
      'retro',
      'after-hours',
      'christmas',
    ]);
    expect(parseTheme(null)).toBe('midnight');
    expect(parseTheme('purple')).toBe('midnight');
    expect(parseTheme('casino')).toBe('emerald');
    expect(parseTheme('retro')).toBe('retro');
    expect(THEMES.map((item) => item.id)).toEqual([...THEME_IDS]);
  });

  it('stores the theme without touching other preferences', () => {
    const store = memory({ 'son-yorum:motion': 'on', 'son-yorum:sound': 'off' });
    expect(readTheme(store)).toBe('midnight');
    writeTheme(store, 'after-hours');
    expect(store.data[THEME_STORAGE_KEY]).toBe('after-hours');
    expect(store.data['son-yorum:motion']).toBe('on');
    expect(store.data['son-yorum:sound']).toBe('off');
    expect(readTheme(store)).toBe('after-hours');
    writeTheme(null, 'emerald');
    expect(readTheme(null)).toBe('midnight');
  });

  it('migrates a saved casino preference to emerald', () => {
    const store = memory({ 'son-yorum:theme': 'casino', 'son-yorum:sound': 'on' });
    expect(readTheme(store)).toBe('emerald');
    expect(store.data[THEME_STORAGE_KEY]).toBe('emerald');
    expect(store.data['son-yorum:sound']).toBe('on');
    expect(THEMES.find((item) => item.id === 'emerald')?.label).toBe('Zümrüt');
  });

  it('applies a theme and a season independently', () => {
    const root = surface('midnight');
    applyTheme(root, 'emerald');
    applySeason(root, 'christmas');
    expect(root.dataset.theme).toBe('emerald');
    expect(root.dataset.season).toBe('christmas');
    applySeason(root, null);
    expect(root.dataset.season).toBeUndefined();
    expect(root.dataset.theme).toBe('emerald');
    applySeason(root, '');
    expect(root.dataset.season).toBeUndefined();
  });

  it('restores the saved theme before the module loads', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    expect(html).toContain("theme === 'casino'");
    expect(html).toContain(THEME_STORAGE_KEY);
    expect(html.indexOf(THEME_STORAGE_KEY)).toBeLessThan(html.indexOf('/src/main.tsx'));
    for (const id of THEME_IDS) {
      expect(html).toContain(id);
      expect(css).toContain(`[data-theme='${id}']`);
    }
    expect(css).toContain('--color-attack: #a33e49');
    expect(css).toContain('--color-defense: #346b99');
    expect(css).toContain('--color-comment: #286c57');
    expect(css).toContain('--color-utility: #694b99');
    expect(css).toContain('--color-card-ink: #f5f3fa');
    expect(css).not.toContain('bg-purple-600');
  });
});
