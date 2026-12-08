import type { CommandContext, GameState } from './types.js';

export function isActive(state: GameState, playerId: string): boolean {
  return state.players[playerId]?.status === 'active';
}

export function activePlayerIds(state: GameState): string[] {
  return state.seatOrder.filter((id) => isActive(state, id));
}

export function isOnline(state: GameState, playerId: string, context: CommandContext): boolean {
  if (context.connectedIds === undefined) return true;
  return context.connectedIds.has(playerId);
}

export function isShadowed(state: GameState, playerId: string): boolean {
  return state.shadowBanned.includes(playerId);
}

export function isVerified(state: GameState, playerId: string): boolean {
  return state.verified.includes(playerId);
}

export function hasSubmission(state: GameState, playerId: string): boolean {
  return Object.hasOwn(state.submissions, playerId);
}

/** Still needs to lock a comment on this tweet. Disconnected players count until grace excuses them. */
export function owesComment(state: GameState, playerId: string): boolean {
  return (
    isActive(state, playerId) &&
    !hasSubmission(state, playerId) &&
    !state.excused.includes(playerId)
  );
}

export function owingIds(state: GameState): string[] {
  return state.seatOrder.filter((id) => owesComment(state, id));
}

export function withoutId<T>(record: Record<string, T>, id: string): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key !== id) next[key] = value;
  }
  return next;
}

export function clearTweetStatuses(state: GameState, playerId: string): void {
  state.blocks = state.blocks.filter((id) => id !== playerId);
  state.shadowBanned = state.shadowBanned.filter((id) => id !== playerId);
  state.verified = state.verified.filter((id) => id !== playerId);
  state.excused = state.excused.filter((id) => id !== playerId);
  state.sonYorum = withoutId(state.sonYorum, playerId);
}
