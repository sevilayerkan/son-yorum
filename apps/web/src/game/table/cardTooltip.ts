/** Space between a card and its floating description. */
export const TOOLTIP_GAP_PX = 8;

/** Distance kept from the viewport edges. */
export const TOOLTIP_MARGIN_PX = 8;

/** Leave and focus changes within this window do not blank the tooltip. */
export const CARD_TIP_BRIDGE_MS = 48;

export interface TooltipBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TooltipPoint {
  top: number;
  left: number;
  above: boolean;
}

/**
 * Places one floating tooltip. Coordinates are viewport positions and do not
 * change the card's layout box.
 */
export function placeCardTooltip(
  anchor: TooltipBox,
  tip: Pick<TooltipBox, 'width' | 'height'>,
  viewport: Pick<TooltipBox, 'width' | 'height'>,
  gap = TOOLTIP_GAP_PX,
  margin = TOOLTIP_MARGIN_PX,
): TooltipPoint {
  const maxLeft = Math.max(margin, viewport.width - tip.width - margin);
  const centered = anchor.left + anchor.width / 2 - tip.width / 2;
  const left = Math.min(Math.max(centered, margin), maxLeft);
  const aboveTop = anchor.top - gap - tip.height;
  const belowTop = anchor.top + anchor.height + gap;
  const above = aboveTop >= margin;
  const maxTop = Math.max(margin, viewport.height - tip.height - margin);
  const top = Math.min(Math.max(above ? aboveTop : belowTop, margin), maxTop);
  return { top, left, above };
}

/** True when enough of the card is inside the hand's visible frame. */
export function cardTipVisible(anchor: TooltipBox, frame: TooltipBox): boolean {
  const left = Math.max(anchor.left, frame.left);
  const right = Math.min(anchor.left + anchor.width, frame.left + frame.width);
  const top = Math.max(anchor.top, frame.top);
  const bottom = Math.min(anchor.top + anchor.height, frame.top + frame.height);
  return right - left >= 32 && bottom - top >= 32;
}
