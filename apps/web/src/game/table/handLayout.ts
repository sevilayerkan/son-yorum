/** w-36. Cards are not shrunk to force a hand onto one screen. */
export const CARD_WIDTH_PX = 144;

/** Gap kept when the hand fits without overlap. Wider hands are not stretched past this. */
export const CARD_GAP_PX = 12;

/** Side-by-side step. Overlap starts only below this. */
export const NATURAL_STEP_PX = CARD_WIDTH_PX + CARD_GAP_PX;

/**
 * Smallest step on a wide table before the hand scrolls.
 * Narrow hands use a larger floor so comment text stays readable.
 */
export const MIN_STEP_PX = 96;

/** Phone and narrow tablet hands scroll with the cards side by side, so no comment is covered. */
export const READABLE_STEP_PX = CARD_WIDTH_PX + 4;

export const NARROW_HAND_PX = 768;

export const WINNER_CONTROL_CLASS = 'btn-play relative z-10 mt-2 px-3 py-1';
export const EVALUATION_CLASS =
  'evaluation-board relative z-10 grid w-full min-w-0 gap-3 lg:grid-cols-2 xl:grid-cols-3';
export const HAND_DOCK_CLASS =
  'hand-dock order-4 min-h-0 min-w-0 border-t border-border bg-surface px-3 pt-1.5 pb-2';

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
  const floor = containerWidth < NARROW_HAND_PX ? READABLE_STEP_PX : MIN_STEP_PX;
  const stepPx = Math.min(NATURAL_STEP_PX, Math.max(floor, fitStep));
  const total = CARD_WIDTH_PX + (cards - 1) * stepPx;
  const scroll = total > available + 1;
  const crowded = scroll || stepPx < CARD_WIDTH_PX;
  return {
    cardWidthPx: CARD_WIDTH_PX,
    stepPx,
    edgeAngle: crowded ? 2 : cards <= 8 ? 4 : 3,
    liftPx,
    scroll,
  };
}

export function fanDegrees(index: number, count: number, edgeAngle: number): number {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  return ((index - mid) / mid) * edgeAngle;
}
