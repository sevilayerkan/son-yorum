import type { PrefStorage } from '../game/table/prefs';

export const THEME_IDS = [
  'twit',
  'midnight',
  'emerald',
  'social',
  'retro',
  'after-hours',
  'christmas',
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME: ThemeId = 'twit';

export const THEME_STORAGE_KEY = 'son-yorum:theme';

export const THEME_CHANGE_EVENT = 'son-yorum:theme-change';

const ALLOWED = new Set<string>(THEME_IDS);

export interface ThemeChoice {
  id: ThemeId;
  label: string;
  background: string;
  surface: string;
  accent: string;
}

/** Preview colors are the approved palette. Readable text uses the CSS tokens. */
export const THEMES: readonly ThemeChoice[] = [
  { id: 'twit', label: 'Twit', background: '#15202b', surface: '#192734', accent: '#1da1f2' },
  { id: 'midnight', label: 'Gece', background: '#10141c', surface: '#202733', accent: '#5b9bf5' },
  { id: 'emerald', label: 'Zümrüt', background: '#0c211a', surface: '#17382b', accent: '#d9b56d' },
  {
    id: 'social',
    label: 'Sosyal kaos',
    background: '#151515',
    surface: '#252525',
    accent: '#f5ce49',
  },
  {
    id: 'retro',
    label: 'Retro internet',
    background: '#e9e5d9',
    surface: '#faf7ee',
    accent: '#a74634',
  },
  {
    id: 'after-hours',
    label: 'Geç saat',
    background: '#21191b',
    surface: '#36282a',
    accent: '#e88e70',
  },
  {
    id: 'christmas',
    label: 'Yılbaşı',
    background: '#14291e',
    surface: '#234132',
    accent: '#e6c47b',
  },
];

export interface ThemeSurface {
  dataset: {
    theme?: string;
    season?: string;
  };
}

export function parseTheme(value: string | null | undefined): ThemeId {
  if (value === 'casino') return 'emerald';
  if (value !== null && value !== undefined && ALLOWED.has(value)) return value as ThemeId;
  return DEFAULT_THEME;
}

export function readTheme(storage: PrefStorage | null): ThemeId {
  try {
    const stored = storage?.getItem(THEME_STORAGE_KEY) ?? null;
    const theme = parseTheme(stored);
    if (stored === 'casino') writeTheme(storage, theme);
    return theme;
  } catch {
    return DEFAULT_THEME;
  }
}

export function writeTheme(storage: PrefStorage | null, theme: ThemeId): void {
  if (storage === null) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode keeps the in-memory choice.
  }
}

export function applyTheme(root: ThemeSurface, theme: ThemeId): void {
  root.dataset.theme = theme;
}

/** Season is a decoration layer. It does not change theme tokens or game state. */
export function applySeason(root: ThemeSurface, season: string | null): void {
  if (season === null || season.length === 0) {
    delete root.dataset.season;
    return;
  }
  root.dataset.season = season;
}
