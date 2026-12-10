import type { BotSpeed } from '@son-yorum/shared';
import type { BotRng } from './rng.js';

export const SPEED_MS: Record<BotSpeed, readonly [number, number]> = {
  fast: [250, 500],
  normal: [600, 1200],
  slow: [1200, 2000],
};

/**
 * Inclusive random delay inside the speed band.
 * A deadline shorter than the band clamps the wait so the action still beats the clock.
 */
export function pacedDelay(speed: BotSpeed, rng: BotRng, deadlineMs: number | null): number {
  const range = SPEED_MS[speed];
  const low = range[0];
  const high = range[1];
  const rolled = low + rng.int(high - low + 1);
  if (deadlineMs === null) return rolled;
  const budget = Math.max(0, deadlineMs - 40);
  return Math.min(rolled, budget);
}
