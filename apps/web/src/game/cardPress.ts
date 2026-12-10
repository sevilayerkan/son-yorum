/** Long press on a coarse pointer shows help and must not play the card. */
export const LONG_PRESS_MS = 500;

/** Movement past this distance is a scroll, not a tap. */
export const CARD_DRAG_PX = 10;

export function pointerDragSuppressesClick(
  dx: number,
  dy: number,
  threshold = CARD_DRAG_PX,
): boolean {
  return dx * dx + dy * dy > threshold * threshold;
}

export function holdOpensHelp(pointerType: string, elapsedMs: number): boolean {
  if (pointerType === 'mouse') return false;
  return elapsedMs >= LONG_PRESS_MS;
}
