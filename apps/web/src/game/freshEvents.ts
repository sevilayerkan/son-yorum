import type { GameEvent } from '@son-yorum/engine';

/**
 * Events appended after `previous`. A replaced history, or a window that dropped
 * the anchor, does not replay. An empty previous list is the first paint.
 */
export function freshHostEvents(
  previous: readonly GameEvent[],
  next: readonly GameEvent[],
): GameEvent[] {
  if (previous.length === 0) return [];
  const anchor = previous[previous.length - 1];
  if (anchor === undefined) return [];
  const at = next.lastIndexOf(anchor);
  if (at === -1) return [];
  return next.slice(at + 1);
}
