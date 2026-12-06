import type { FeelCue } from './feel';

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  context ??= new AudioContext();
  return context;
}

/** Unlocks audio after a click. Browsers ignore sound before a gesture. */
export function unlockSound(): void {
  const ctx = audio();
  if (ctx?.state === 'suspended') void ctx.resume();
}

/** Short original tones. No music and no external files. */
export function playCue(cue: FeelCue, volume: number): void {
  if (volume <= 0) return;
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes: number[] =
    cue === 'attack'
      ? [196, 146]
      : cue === 'winner'
        ? [523, 659, 784]
        : cue === 'reveal'
          ? [440, 554]
          : cue === 'direction'
            ? [330, 494]
            : cue === 'draw'
              ? [392]
              : [494];
  notes.forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = cue === 'attack' ? 'sawtooth' : 'triangle';
    osc.frequency.value = frequency;
    const start = now + index * 0.09;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.min(volume, 1) * 0.08, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}
