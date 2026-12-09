/** w-36. Cards are not shrunk to force a hand onto one screen. */
export const CARD_WIDTH_PX = 144;

/** Enough of each card stays clickable in a large hand. */
export const MIN_STEP_PX = 36;

export const WINNER_CONTROL_CLASS = 'btn-play relative z-10 mt-2 px-3 py-1';
export const EVALUATION_CLASS = 'evaluation-board relative z-10 grid gap-3 sm:grid-cols-2';
export const HAND_DOCK_CLASS =
  'hand-dock order-4 min-h-0 min-w-0 overflow-x-hidden overflow-y-auto border-t border-white/10 bg-surface p-3';

export interface HandGeometry {
  cardWidthPx: number;
  stepPx: number;
  edgeAngle: number;
  liftPx: number;
  scroll: boolean;
}

export function handGeometry(count: number, containerWidth: number): HandGeometry {
  const cards = Math.max(1, Math.floor(count));
  const available = Math.max(0, containerWidth) - 16;
  const edgeAngle = cards <= 6 ? 6 : cards <= 12 ? 4 : cards <= 20 ? 2.5 : 1.5;
  const liftPx = cards <= 6 ? 22 : 16;
  if (cards === 1) {
    return {
      cardWidthPx: CARD_WIDTH_PX,
      stepPx: CARD_WIDTH_PX,
      edgeAngle: 0,
      liftPx,
      scroll: false,
    };
  }
  const spacious = cards <= 6;
  const desired = spacious ? CARD_WIDTH_PX + 8 : cards <= 12 ? 72 : cards <= 20 ? 48 : MIN_STEP_PX;
  const fitStep = (Math.max(available, CARD_WIDTH_PX) - CARD_WIDTH_PX) / (cards - 1);
  const stepPx = spacious || fitStep >= desired ? desired : Math.max(MIN_STEP_PX, fitStep);
  const total = CARD_WIDTH_PX + (cards - 1) * stepPx;
  return {
    cardWidthPx: CARD_WIDTH_PX,
    stepPx,
    edgeAngle,
    liftPx,
    scroll: total > Math.max(available, 0) + 1,
  };
}

export function fanDegrees(index: number, count: number, edgeAngle: number): number {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  return ((index - mid) / mid) * edgeAngle;
}
