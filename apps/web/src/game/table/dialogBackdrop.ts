export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * A click on a modal dialog's backdrop reaches the dialog element itself, at a point outside
 * its box. A click inside the box on the dialog's own padding also targets the dialog, so the
 * point decides. Keyboard activation targets the focused control, never the dialog.
 */
export function clickIsOnBackdrop(
  targetIsDialog: boolean,
  point: { x: number; y: number },
  box: Box,
): boolean {
  if (!targetIsDialog) return false;
  return point.x < box.left || point.x > box.right || point.y < box.top || point.y > box.bottom;
}
