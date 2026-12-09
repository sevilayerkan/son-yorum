import { describe, expect, it } from 'vitest';
import { clampVolume, oncePerIncident, readPrefs, writePrefs, type PrefStorage } from './prefs.js';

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

describe('table preferences', () => {
  it('defaults sound off and follows reduced motion until the player chooses', () => {
    expect(readPrefs(memory(), null, false)).toMatchObject({
      motionOn: true,
      soundOn: false,
      volume: 0.5,
    });
    expect(readPrefs(memory(), null, true).motionOn).toBe(false);
    expect(readPrefs(memory({ 'son-yorum:sound': 'on' }), null, true)).toMatchObject({
      soundOn: true,
      motionOn: false,
    });
    expect(readPrefs(memory({ 'son-yorum:motion': 'on' }), null, true).motionOn).toBe(true);
    expect(readPrefs(memory({ 'son-yorum:motion': 'off' }), null, false).motionOn).toBe(false);
  });

  it('migrates a session value and persists volume locally', () => {
    const local = memory();
    const session = memory({ 'son-yorum:sound': 'on', 'son-yorum:volume': '0.2' });
    expect(readPrefs(local, session, false)).toMatchObject({ soundOn: true, volume: 0.2 });
    const prefs = { motionOn: false, soundOn: true, volume: 1.8 };
    writePrefs([local, session], prefs);
    expect(local.data['son-yorum:motion']).toBe('off');
    expect(local.data['son-yorum:sound']).toBe('on');
    expect(local.data['son-yorum:volume']).toBe('1');
    expect(readPrefs(local, null, true)).toMatchObject({
      motionOn: false,
      soundOn: true,
      volume: 1,
    });
    expect(clampVolume(Number.NaN)).toBe(0.5);
    expect(clampVolume(-2)).toBe(0);
  });

  it('does not replay the same last-card incident', () => {
    const store = memory();
    expect(oncePerIncident(store, 'r1:p1')).toBe(true);
    expect(oncePerIncident(store, 'r1:p1')).toBe(false);
    expect(oncePerIncident(store, 'r2:p1')).toBe(true);
    expect(oncePerIncident(null, 'r1:p1')).toBe(true);
  });
});
