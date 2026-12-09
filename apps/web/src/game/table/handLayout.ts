/** w-36. Cards are not shrunk to force a hand onto one screen. */
export const CARD_WIDTH_PX = 144;

/** Gap kept when the hand fits without overlap. Wider hands are not stretched past this. */
export const CARD_GAP_PX = 12;

/** Side-by-side step. Overlap starts only below this. */
export const NATURAL_STEP_PX = CARD_WIDTH_PX + CARD_GAP_PX;

/**
 * Smallest step before the hand scrolls sideways.
 * A tighter step hides comment text under the next card.
 */
export const MIN_STEP_PX = 96;

export const WINNER_CONTROL_CLASS = 'btn-play relative z-10 mt-2 px-3 py-1';
export const EVALUATION_CLASS = 'evaluation-board relative z-10 grid gap-3 sm:grid-cols-2';
export const HAND_DOCK_CLASS =
  'hand-dock order-4 min-h-0 min-w-0 border-t border-white/10 bg-surface p-3';

export interface HandGeometry {
  cardWidthPx: number;
  stepPx: number;
  edgeAngle: number;
  liftPx: number;
  scroll: boolean;
}

export function handGeometry(count: number, containerWidth: number): HandGeometry {
  const cards = Math.max(1, Math.floor(count));
  const available = Math.max(0, containerWidth) - 24;
  const liftPx = cards <= 8 ? 22 : 16;
  if (cards === 1) {
    return {
      cardWidthPx: CARD_WIDTH_PX,
      stepPx: CARD_WIDTH_PX,
      edgeAngle: 0,
      liftPx,
      scroll: false,
    };
  }
  const fitStep = (Math.max(available, CARD_WIDTH_PX) - CARD_WIDTH_PX) / (cards - 1);
  const stepPx = Math.min(NATURAL_STEP_PX, Math.max(MIN_STEP_PX, fitStep));
  const total = CARD_WIDTH_PX + (cards - 1) * stepPx;
  const crowded = stepPx < CARD_WIDTH_PX;
  return {
    cardWidthPx: CARD_WIDTH_PX,
    stepPx,
    edgeAngle: crowded ? 2 : cards <= 8 ? 4 : 3,
    liftPx,
    scroll: total > available + 1,
  };
}

export function fanDegrees(index: number, count: number, edgeAngle: number): number {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  return ((index - mid) / mid) * edgeAngle;
}
