export type SoundCue =
  | 'deal'
  | 'draw'
  | 'play'
  | 'reveal'
  | 'attack'
  | 'defense'
  | 'exchange'
  | 'direction'
  | 'last-call'
  | 'winner'
  | 'match';

export interface ToneStep {
  frequency: number;
  type: OscillatorType;
  at: number;
  dur: number;
}

/** Peak gain before the user volume multiplier. Kept deliberately quiet. */
export const PEAK_GAIN = 0.07;

/** Same cue inside this window is dropped so chains and large draws do not stack. */
export const MIN_SOUND_GAP_MS = 240;

const TONES: Record<SoundCue, readonly ToneStep[]> = {
  deal: [{ frequency: 523, type: 'triangle', at: 0, dur: 0.07 }],
  draw: [{ frequency: 392, type: 'triangle', at: 0, dur: 0.08 }],
  play: [{ frequency: 494, type: 'triangle', at: 0, dur: 0.09 }],
  reveal: [
    { frequency: 440, type: 'triangle', at: 0, dur: 0.07 },
    { frequency: 554, type: 'triangle', at: 0.07, dur: 0.09 },
  ],
  attack: [
    { frequency: 196, type: 'sawtooth', at: 0, dur: 0.1 },
    { frequency: 146, type: 'square', at: 0.05, dur: 0.09 },
  ],
  defense: [
    { frequency: 349, type: 'sine', at: 0, dur: 0.09 },
    { frequency: 523, type: 'sine', at: 0.08, dur: 0.11 },
  ],
  exchange: [
    { frequency: 370, type: 'triangle', at: 0, dur: 0.06 },
    { frequency: 311, type: 'triangle', at: 0.07, dur: 0.07 },
  ],
  direction: [
    { frequency: 330, type: 'triangle', at: 0, dur: 0.07 },
    { frequency: 494, type: 'triangle', at: 0.08, dur: 0.09 },
  ],
  'last-call': [
    { frequency: 659, type: 'square', at: 0, dur: 0.06 },
    { frequency: 880, type: 'square', at: 0.08, dur: 0.08 },
  ],
  winner: [
    { frequency: 523, type: 'triangle', at: 0, dur: 0.07 },
    { frequency: 659, type: 'triangle', at: 0.07, dur: 0.07 },
    { frequency: 784, type: 'triangle', at: 0.14, dur: 0.09 },
  ],
  match: [
    { frequency: 392, type: 'triangle', at: 0, dur: 0.09 },
    { frequency: 523, type: 'triangle', at: 0.1, dur: 0.12 },
  ],
};

/** Every cue the game can play, taken from the tone table. */
export const SOUND_CUES = Object.keys(TONES) as SoundCue[];

export function cueTones(cue: SoundCue): readonly ToneStep[] {
  return TONES[cue];
}

export function toneSpan(cue: SoundCue): number {
  return cueTones(cue).reduce((max, tone) => Math.max(max, tone.at + tone.dur), 0);
}

/** Drops a repeated cue inside the gap. Different cues can still play. */
export function allowSound(
  recent: Map<string, number>,
  key: string,
  now: number,
  gapMs = MIN_SOUND_GAP_MS,
): boolean {
  const previous = recent.get(key);
  if (previous !== undefined && now - previous < gapMs) return false;
  recent.set(key, now);
  return true;
}

export function soundsToPlay(cues: readonly SoundCue[], max = 2): SoundCue[] {
  const unique: SoundCue[] = [];
  for (const cue of cues) {
    if (unique.includes(cue)) continue;
    unique.push(cue);
    if (unique.length >= max) break;
  }
  return unique;
}
