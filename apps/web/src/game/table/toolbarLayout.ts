import type { TooltipBox, TooltipPoint } from './cardTooltip';

/** Room code, round and phase stay readable beside the actions. */
export const TOOLBAR_MIN_INFO_PX = 168;

/** Gap between the room summary and the action cluster. */
export const TOOLBAR_CLUSTER_GAP_PX = 8;

export const TOOLBAR_LABELS = {
  settings: 'Ayarlar',
  rules: 'Kurallar',
  leave: 'Ayrıl',
  motion: 'Animasyonlar',
  sound: 'Ses efektleri',
  volume: 'Ses seviyesi',
} as const;

/**
 * Icon buttons when the measured text cluster plus a readable summary
 * do not fit the toolbar's own width. Sidebars shrink that width.
 */
export function toolbarUsesIcons(
  containerWidth: number,
  textActionsWidth: number,
  minInfoWidth = TOOLBAR_MIN_INFO_PX,
  gap = TOOLBAR_CLUSTER_GAP_PX,
): boolean {
  if (containerWidth <= 0 || textActionsWidth <= 0) return false;
  return containerWidth < textActionsWidth + minInfoWidth + gap;
}

/** The volume slider follows the existing sound switch. */
export function volumeSliderDisabled(soundOn: boolean): boolean {
  return !soundOn;
}

/** Display label. The stored value stays a 0–1 gain. */
export function volumePercentLabel(volume: number): string {
  const gain = Math.min(1, Math.max(0, volume));
  return `${Math.round(gain * 100)}%`;
}

function intersects(
  top: number,
  left: number,
  size: Pick<TooltipBox, 'width' | 'height'>,
  reserved: TooltipBox | null,
): boolean {
  if (reserved === null) return false;
  const right = left + size.width;
  const bottom = top + size.height;
  return (
    left < reserved.left + reserved.width &&
    right > reserved.left &&
    top < reserved.top + reserved.height &&
    bottom > reserved.top
  );
}

/**
 * Viewport coordinates for the settings panel. The result is not part of
 * the toolbar's layout, so opening it does not change the header height.
 */
export function placeSettingsPopover(
  anchor: TooltipBox,
  popover: Pick<TooltipBox, 'width' | 'height'>,
  viewport: Pick<TooltipBox, 'width' | 'height'>,
  reserved: TooltipBox | null = null,
  gap = 8,
  margin = 8,
): TooltipPoint {
  const maxLeft = Math.max(margin, viewport.width - popover.width - margin);
  const aligned = anchor.left + anchor.width - popover.width;
  const left = Math.min(Math.max(aligned, margin), maxLeft);
  const below = anchor.top + anchor.height + gap;
  const above = anchor.top - gap - popover.height;
  const maxTop = Math.max(margin, viewport.height - popover.height - margin);
  const fits = (top: number): boolean =>
    top >= margin &&
    top + popover.height <= viewport.height - margin &&
    !intersects(top, left, popover, reserved);

  let top = below;
  if (fits(below)) top = below;
  else if (fits(above)) top = above;
  else if (reserved !== null) top = reserved.top - gap - popover.height;
  top = Math.min(Math.max(top, margin), maxTop);
  return { top, left, above: top + popover.height <= anchor.top };
}
