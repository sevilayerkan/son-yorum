import type { RoomStatus } from '@son-yorum/shared';

let pendingDeal: string | null = null;
let pendingMatch: string | null = null;
let last: { code: string; status: RoomStatus } | null = null;
const markedDeals = new Set<string>();

/** Arms a deal only when this client watched lobby→play or finished→rematch. */
export function observeRoom(code: string, status: RoomStatus): void {
  const previous = last?.code === code ? last.status : null;
  if ((previous === 'lobby' || previous === 'finished') && status === 'playing') pendingDeal = code;
  if (previous === 'playing' && status === 'finished') pendingMatch = code;
  if (status === 'lobby') pendingDeal = null;
  last = { code, status };
}

export function consumeDeal(code: string): boolean {
  if (pendingDeal !== code) return false;
  pendingDeal = null;
  return true;
}

export function consumeMatch(code: string): boolean {
  if (pendingMatch !== code) return false;
  pendingMatch = null;
  return true;
}

export function markDealPlayed(id: string): boolean {
  if (markedDeals.has(id)) return false;
  markedDeals.add(id);
  if (markedDeals.size > 24) {
    const first = markedDeals.values().next().value;
    if (first !== undefined) markedDeals.delete(first);
  }
  return true;
}

export function resetDealWitness(): void {
  pendingDeal = null;
  pendingMatch = null;
  last = null;
  markedDeals.clear();
}
