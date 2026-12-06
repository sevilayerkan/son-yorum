import type { GameState } from './types.js';

export function isActive(state: GameState, playerId: string): boolean {
  return state.players[playerId]?.status === 'active';
}

export function activePlayerIds(state: GameState): string[] {
  return state.seatOrder.filter((id) => isActive(state, id));
}

/** Next active player after `fromId` in seat order and current direction; null if none. */
export function nextActiveAfter(
  state: GameState,
  fromId: string,
  exclude: ReadonlySet<string> = new Set(),
): string | null {
  const seats = state.seatOrder;
  const start = seats.indexOf(fromId);
  if (start === -1) return null;
  for (let step = 1; step <= seats.length; step++) {
    const index = (((start + step * state.direction) % seats.length) + seats.length) % seats.length;
    const candidate = seats[index];
    if (candidate !== undefined && isActive(state, candidate) && !exclude.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/** Active players starting from `startId` (inclusive if active) in current direction. */
export function activeInTurnOrder(state: GameState, startId: string): string[] {
  const order: string[] = [];
  if (isActive(state, startId)) order.push(startId);
  let current = startId;
  for (;;) {
    const next = nextActiveAfter(state, current, new Set([...order, startId]));
    if (next === null) break;
    order.push(next);
    current = next;
  }
  return order;
}
