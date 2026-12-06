export const DRAW_FLIGHT_MS = 420;

export interface FlightBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Cards that appeared in the hand after a confirmed draw.
 * A null origin is the first snapshot or a reconnect: nothing flies.
 */
export function drawnInstanceIds(
  originIds: readonly string[] | null,
  nextIds: readonly string[],
): string[] {
  if (originIds === null) return [];
  const origin = new Set(originIds);
  return nextIds.filter((id) => !origin.has(id));
}

export function boxFromRect(rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>): FlightBox {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

export function isUsableBox(box: FlightBox): boolean {
  return box.width > 0 && box.height > 0;
}

export function drawFlightTransform(from: FlightBox, to: FlightBox): string {
  return `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`;
}
