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

const OFF: SeasonalPrefs = { snow: false, lights: false, decor: false };

function flag(value: unknown): boolean {
  return value === true;
}

export function parseSeasonal(raw: string | null | undefined): SeasonalPrefs {
  if (raw === null || raw === undefined || raw.length === 0) return { ...OFF };
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return { ...OFF };
    const record = value as { snow?: unknown; lights?: unknown; decor?: unknown };
    return {
      snow: flag(record.snow),
      lights: flag(record.lights),
      decor: flag(record.decor),
    };
  } catch {
    return { ...OFF };
  }
}

export function readSeasonal(storage: PrefStorage | null): SeasonalPrefs {
  try {
    return parseSeasonal(storage?.getItem(SEASONAL_STORAGE_KEY) ?? null);
  } catch {
    return { ...OFF };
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
