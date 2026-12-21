import type { PrefStorage } from '../game/table/prefs';

export const SEASONAL_STORAGE_KEY = 'son-yorum:seasonal';

export const SEASONAL_CHANGE_EVENT = 'son-yorum:seasonal-change';

export interface SeasonalPrefs {
  snow: boolean;
  lights: boolean;
  decor: boolean;
}

export interface SeasonalSurface {
  dataset: {
    theme?: string;
    snow?: string;
    lights?: string;
    decor?: string;
  };
}

/** Decorations are on until the player turns a flag off. Reduced motion freezes the snow. */
export const SEASONAL_DEFAULTS: SeasonalPrefs = { snow: true, lights: true, decor: true };

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function parseSeasonal(raw: string | null | undefined): SeasonalPrefs {
  if (raw === null || raw === undefined || raw.length === 0) return { ...SEASONAL_DEFAULTS };
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return { ...SEASONAL_DEFAULTS };
    const record = value as { snow?: unknown; lights?: unknown; decor?: unknown };
    return {
      snow: flag(record.snow, SEASONAL_DEFAULTS.snow),
      lights: flag(record.lights, SEASONAL_DEFAULTS.lights),
      decor: flag(record.decor, SEASONAL_DEFAULTS.decor),
    };
  } catch {
    return { ...SEASONAL_DEFAULTS };
  }
}

export function readSeasonal(storage: PrefStorage | null): SeasonalPrefs {
  try {
    return parseSeasonal(storage?.getItem(SEASONAL_STORAGE_KEY) ?? null);
  } catch {
    return { ...SEASONAL_DEFAULTS };
  }
}

export function writeSeasonal(storage: PrefStorage | null, prefs: SeasonalPrefs): void {
  if (storage === null) return;
  try {
    storage.setItem(
      SEASONAL_STORAGE_KEY,
      JSON.stringify({ snow: prefs.snow, lights: prefs.lights, decor: prefs.decor }),
    );
  } catch {
    // Private mode keeps the in-memory choice.
  }
}

/** Decoration flags. They do not write theme tokens. */
export function applySeasonal(root: SeasonalSurface, prefs: SeasonalPrefs): void {
  root.dataset.snow = prefs.snow ? 'on' : 'off';
  root.dataset.lights = prefs.lights ? 'on' : 'off';
  root.dataset.decor = prefs.decor ? 'on' : 'off';
}
