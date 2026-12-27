import type { PrefStorage } from '../game/table/prefs';

export const STREAMER_STORAGE_KEY = 'son-yorum:streamer';

export const STREAMER_CHANGE_EVENT = 'son-yorum:streamer-change';

/** Streamer mode is a local display choice. It is off until this browser turns it on. */
export function readStreamer(storage: PrefStorage | null): boolean {
  try {
    return storage?.getItem(STREAMER_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function writeStreamer(storage: PrefStorage | null, on: boolean): void {
  if (storage === null) return;
  try {
    storage.setItem(STREAMER_STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Private mode keeps the in-memory choice.
  }
}

/** Fixed bullets. Nothing about the real code, not even its length, reaches the screen. */
export const MASKED_ROOM_CODE = '••••••';
