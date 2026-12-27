import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../game/table/prefs';
import { MASKED_ROOM_CODE, readStreamer, STREAMER_STORAGE_KEY, writeStreamer } from './streamer';

function memory(initial: Record<string, string> = {}): PrefStorage {
  const data = { ...initial };
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('streamer mode', () => {
  it('is off by default and for unknown values', () => {
    expect(readStreamer(null)).toBe(false);
    expect(readStreamer(memory())).toBe(false);
    expect(readStreamer(memory({ [STREAMER_STORAGE_KEY]: 'yes' }))).toBe(false);
  });

  it('round-trips the local choice', () => {
    const store = memory();
    writeStreamer(store, true);
    expect(readStreamer(store)).toBe(true);
    writeStreamer(store, false);
    expect(readStreamer(store)).toBe(false);
  });

  it('masks without exposing any character of the code', () => {
    expect(MASKED_ROOM_CODE).toMatch(/^•+$/);
  });

  it('routes every visible room code through the masking component', () => {
    const files = [
      '../pages/LobbyPage.tsx',
      '../pages/PlayPage.tsx',
      '../pages/ResultsPage.tsx',
      '../game/table/GameToolbar.tsx',
    ];
    for (const file of files) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(source, file).toContain('<RoomCode');
      expect(source, file).not.toMatch(/>\s*\{(room\.code|roomCode)\}/);
      expect(source, file).not.toMatch(/·\s*\{room\.code\}/);
    }
  });

  it('offers the toggle in both settings panels', () => {
    for (const file of ['./SettingsButton.tsx', '../game/table/GameToolbar.tsx']) {
      expect(readFileSync(new URL(file, import.meta.url), 'utf8'), file).toContain(
        '<StreamerToggle />',
      );
    }
  });
});
