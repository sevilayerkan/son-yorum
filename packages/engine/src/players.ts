import type { GameState, StatusEffectType } from './types.js';

export function isActive(state: GameState, playerId: string): boolean {
  return Object.hasOwn(state.players, playerId) && state.players[playerId]?.status === 'active';
}

export function activePlayerIds(state: GameState): string[] {
  return state.seatOrder.filter((id) => isActive(state, id));
}

export function hasStatus(state: GameState, playerId: string, type: StatusEffectType): boolean {
  return state.statuses.some(
    (status) =>
      status.type === type && status.playerId === playerId && status.round === state.round,
  );
}

export const isBlocked = (state: GameState, id: string): boolean => hasStatus(state, id, 'blocked');
export const isShadowBanned = (state: GameState, id: string): boolean =>
  hasStatus(state, id, 'shadowBanned');
export const isProtected = (state: GameState, id: string): boolean =>
  hasStatus(state, id, 'verified');

/** Takes part in this round's sequential windows and comment selection. */
export function isParticipant(state: GameState, playerId: string): boolean {
  return isActive(state, playerId) && !isBlocked(state, playerId);
}

export function participantIds(state: GameState): string[] {
  return state.seatOrder.filter((id) => isParticipant(state, id));
}

/** Cards a player still owns: hand plus own unresolved cards on the table. */
export function ownedCardCount(state: GameState, playerId: string): number {
  const entry = state.table[playerId];
  const onTable = entry ? entry.commentIds.length + entry.specialIds.length : 0;
  return (state.hands[playerId]?.length ?? 0) + onTable;
}

/** Next player after `fromId` in seat order and current direction matching `accept`. */
export function nextPlayerAfter(
  state: GameState,
  fromId: string,
  accept: (playerId: string) => boolean,
): string | null {
  const seats = state.seatOrder;
  const start = seats.indexOf(fromId);
  if (start === -1) return null;
  for (let step = 1; step <= seats.length; step++) {
    const index = (((start + step * state.direction) % seats.length) + seats.length) % seats.length;
    const candidate = seats[index];
    if (candidate !== undefined && accept(candidate)) return candidate;
  }
  return null;
}

export function nextActiveAfter(state: GameState, fromId: string): string | null {
  return nextPlayerAfter(state, fromId, (id) => isActive(state, id));
}

/** Players matching `accept`, starting at `startId` (inclusive) in current direction. */
export function playersInTurnOrder(
  state: GameState,
  startId: string,
  accept: (playerId: string) => boolean,
): string[] {
  const seats = state.seatOrder;
  const start = Math.max(seats.indexOf(startId), 0);
  const order: string[] = [];
  for (let step = 0; step < seats.length; step++) {
    const index = (((start + step * state.direction) % seats.length) + seats.length) % seats.length;
    const candidate = seats[index];
    if (candidate !== undefined && accept(candidate)) order.push(candidate);
  }
  return order;
}

export function activeInTurnOrder(state: GameState, startId: string): string[] {
  return playersInTurnOrder(state, startId, (id) => isActive(state, id));
}
