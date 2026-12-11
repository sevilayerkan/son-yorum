export interface TablePrefs {
  motionOn: boolean;
  soundOn: boolean;
  volume: number;
}

export interface PrefStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

const MOTION = 'son-yorum:motion';
const SOUND = 'son-yorum:sound';
const VOLUME = 'son-yorum:volume';
const INCIDENTS = 'son-yorum:incidents';

export const PREFS_CHANGE_EVENT = 'son-yorum:prefs-change';

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, Math.round(value * 10) / 10));
}

function readKey(
  primary: PrefStorage | null,
  fallback: PrefStorage | null,
  key: string,
): string | null {
  try {
    const stored = primary?.getItem(key);
    if (stored !== undefined && stored !== null) return stored;
    return fallback?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/**
 * Sound defaults off, matching the previous session preference.
 * Motion follows the stored choice, otherwise the reduced-motion setting.
 */
export function readPrefs(
  primary: PrefStorage | null,
  fallback: PrefStorage | null,
  reducedMotion: boolean,
): TablePrefs {
  const motion = readKey(primary, fallback, MOTION);
  const sound = readKey(primary, fallback, SOUND);
  const volume = readKey(primary, fallback, VOLUME);
  return {
    motionOn: motion === 'on' ? true : motion === 'off' ? false : !reducedMotion,
    soundOn: sound === 'on',
    volume: clampVolume(volume === null ? 0.5 : Number(volume)),
  };
}

export function writePrefs(stores: readonly (PrefStorage | null)[], prefs: TablePrefs): void {
  const entries: readonly (readonly [string, string])[] = [
    [MOTION, prefs.motionOn ? 'on' : 'off'],
    [SOUND, prefs.soundOn ? 'on' : 'off'],
    [VOLUME, String(clampVolume(prefs.volume))],
  ];
  for (const store of stores) {
    if (store === null) continue;
    try {
      for (const [key, value] of entries) store.setItem(key, value);
    } catch {
      // Private mode and blocked storage keep the in-memory choice.
    }
  }
}

/** True the first time this incident id is seen in the tab. Refresh does not replay it. */
export function oncePerIncident(storage: PrefStorage | null, id: string): boolean {
  if (storage === null) return true;
  try {
    const raw = storage.getItem(INCIDENTS) ?? '';
    const seen = raw.split(' ').filter((item) => item.length > 0);
    if (seen.includes(id)) return false;
    seen.push(id);
    storage.setItem(INCIDENTS, seen.slice(-40).join(' '));
    return true;
  } catch {
    return true;
  }
}
