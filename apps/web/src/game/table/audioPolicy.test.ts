import { describe, expect, it } from 'vitest';
import {
  allowSound,
  cueTones,
  MIN_SOUND_GAP_MS,
  PEAK_GAIN,
  SOUND_CUES,
  soundsToPlay,
  toneSpan,
  type SoundCue,
} from './audioPolicy.js';

const CUES: SoundCue[] = [
  'deal',
  'draw',
  'play',
  'reveal',
  'attack',
  'defense',
  'exchange',
  'direction',
  'last-call',
  'winner',
  'match',
];

describe('audio policy', () => {
  it('keeps every cue short, distinct, and quiet', () => {
    expect(PEAK_GAIN).toBeLessThanOrEqual(0.08);
    const signatures = new Set<string>();
    for (const cue of CUES) {
      expect(toneSpan(cue)).toBeLessThanOrEqual(0.25);
      expect(cueTones(cue).length).toBeGreaterThan(0);
      signatures.add(
        cueTones(cue)
          .map((tone) => tone.frequency)
          .join('-'),
      );
    }
    expect(signatures.size).toBe(CUES.length);
    expect([...SOUND_CUES].sort()).toEqual([...CUES].sort());
    expect(cueTones('attack')[0]?.frequency).not.toBe(cueTones('defense')[0]?.frequency);
  });

  it('drops overlapping copies of one cue and still allows a different one', () => {
    const recent = new Map<string, number>();
    expect(allowSound(recent, 'attack', 0, MIN_SOUND_GAP_MS)).toBe(true);
    expect(allowSound(recent, 'attack', 80, MIN_SOUND_GAP_MS)).toBe(false);
    expect(allowSound(recent, 'defense', 80, MIN_SOUND_GAP_MS)).toBe(true);
    expect(allowSound(recent, 'attack', 300, MIN_SOUND_GAP_MS)).toBe(true);
  });

  it('plays one draw sound for a large batch', () => {
    expect(soundsToPlay(['draw', 'draw', 'draw', 'draw'])).toEqual(['draw']);
    expect(soundsToPlay(['attack', 'draw', 'reveal'])).toEqual(['attack', 'draw']);
  });
});
