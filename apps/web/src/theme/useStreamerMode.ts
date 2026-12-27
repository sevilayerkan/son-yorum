import { useEffect, useState } from 'react';
import type { PrefStorage } from '../game/table/prefs';
import { readStreamer, STREAMER_CHANGE_EVENT, writeStreamer } from './streamer';

function browserStorage(): PrefStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Streamer mode, kept in step across every control and tab. */
export function useStreamerMode(): { on: boolean; set: (next: boolean) => void } {
  const [on, setOn] = useState(() => readStreamer(browserStorage()));

  useEffect(() => {
    const sync = (): void => {
      setOn(readStreamer(browserStorage()));
    };
    window.addEventListener(STREAMER_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(STREAMER_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function set(next: boolean): void {
    writeStreamer(browserStorage(), next);
    setOn(next);
    window.dispatchEvent(new Event(STREAMER_CHANGE_EVENT));
  }

  return { on, set };
}
