import { allowSound, cueTones, PEAK_GAIN, type SoundCue } from './audioPolicy.js';

let context: AudioContext | null = null;
let unlocked = false;
const recent = new Map<string, number>();

function audio(): AudioContext | null {
  if (!unlocked || typeof window === 'undefined') return null;
  if (context) return context;
  if (typeof AudioContext === 'undefined') return null;
  try {
    context = new AudioContext();
  } catch {
    context = null;
  }
  return context;
}

/** Unlocks audio after a gesture. Browsers ignore sound before that. */
export function unlockSound(): void {
  unlocked = true;
  try {
    const ctx = audio();
    if (ctx?.state === 'suspended') void ctx.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

export function soundUnlocked(): boolean {
  return unlocked;
}

/** Read-only. Does not create a context or play a tone. */
export function soundContextState(): AudioContextState | 'none' {
  return context?.state ?? 'none';
}

/** Short original tones. No music and no external files. */
export function playCue(cue: SoundCue, volume: number, dedupeKey = cue): void {
  if (!unlocked || volume <= 0) return;
  if (!allowSound(recent, dedupeKey, performance.now())) return;
  let ctx: AudioContext | null;
  try {
    ctx = audio();
  } catch {
    ctx = null;
  }
  if (!ctx) return;
  const peak = Math.min(Math.max(volume, 0), 1) * PEAK_GAIN;
  const now = ctx.currentTime;
  for (const tone of cueTones(cue)) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tone.type;
    osc.frequency.value = tone.frequency;
    const start = now + tone.at;
    const end = start + tone.dur;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
}

/** Drops the context when sound is turned off. */
export function releaseSound(): void {
  const current = context;
  context = null;
  recent.clear();
  if (current === null) return;
  void current.close().catch(() => undefined);
}
