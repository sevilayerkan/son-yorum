/** Long press on a coarse pointer shows help and must not play the card. */
export const LONG_PRESS_MS = 500;

export function holdOpensHelp(pointerType: string, elapsedMs: number): boolean {
  if (pointerType === 'mouse') return false;
  return elapsedMs >= LONG_PRESS_MS;
}
