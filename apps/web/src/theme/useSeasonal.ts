import { useEffect, useState } from 'react';
import type { PrefStorage } from '../game/table/prefs';
import {
  applySeasonal,
  readSeasonal,
  SEASONAL_CHANGE_EVENT,
  writeSeasonal,
  type SeasonalPrefs,
} from './seasonal';

function browserStorage(): PrefStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useSeasonal(): {
  prefs: SeasonalPrefs;
  update: (patch: Partial<SeasonalPrefs>) => void;
} {
  const [prefs, setPrefs] = useState<SeasonalPrefs>(() => readSeasonal(browserStorage()));

  useEffect(() => {
    applySeasonal(document.documentElement, prefs);
  }, [prefs]);

  useEffect(() => {
    const sync = (): void => {
      setPrefs(readSeasonal(browserStorage()));
    };
    window.addEventListener(SEASONAL_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SEASONAL_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function update(patch: Partial<SeasonalPrefs>): void {
    const next = { ...readSeasonal(browserStorage()), ...patch };
    writeSeasonal(browserStorage(), next);
    setPrefs(next);
    window.dispatchEvent(new Event(SEASONAL_CHANGE_EVENT));
  }

  return { prefs, update };
}
