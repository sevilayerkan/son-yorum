import type { SelectionStatus, SpecialEffectId } from '@son-yorum/engine';
import { DRAW_FLIGHT_MS, type FlightBox } from './drawFlight.js';

export const CARD_FLIGHT_MS = DRAW_FLIGHT_MS;

export interface FlightFace {
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
  title: string;
  body: string;
}

export interface PlayFlight {
  id: string;
  kind: 'comment' | 'special';
  from: FlightBox;
  to: FlightBox;
  active: boolean;
  face: FlightFace | null;
  flipToBack: boolean;
  continueToDiscard: boolean;
  badge: number | null;
}

export interface SelectionSeat {
  id: string;
  selectionStatus: SelectionStatus | null;
}

/** Cards that left the hand after a confirmed play. Null origin is reconnect: nothing flies. */
export function cardsLeftHand(
  originIds: readonly string[] | null,
  nextIds: readonly string[],
): string[] {
  if (originIds === null) return [];
  const next = new Set(nextIds);
  return originIds.filter((id) => !next.has(id));
}

export function selectionStatusMap(
  players: readonly SelectionSeat[],
): Map<string, SelectionStatus | null> {
  return new Map(players.map((player) => [player.id, player.selectionStatus]));
}

/** Players whose comments just locked. First snapshot yields nothing. */
export function newlyLockedPlayerIds(
  prev: ReadonlyMap<string, SelectionStatus | null> | null,
  next: ReadonlyMap<string, SelectionStatus | null>,
): string[] {
  if (prev === null) return [];
  const ids: string[] = [];
  for (const [id, status] of next) {
    if (status === 'locked' && prev.get(id) !== 'locked') ids.push(id);
  }
  return ids;
}

/** Locked comments cancelled by the server (DM / Takipten çık / Hesap çalındı / pass). */
export function unlockedPlayerIds(
  prev: ReadonlyMap<string, SelectionStatus | null> | null,
  next: ReadonlyMap<string, SelectionStatus | null>,
): string[] {
  if (prev === null) return [];
  const ids: string[] = [];
  for (const [id, status] of prev) {
    if (status === 'locked' && next.get(id) !== 'locked') ids.push(id);
  }
  return ids;
}

export function lockedSubmitCount(players: readonly SelectionSeat[]): number {
  return players.filter((player) => player.selectionStatus === 'locked').length;
}

/** Attack cards stay pending; other specials are discarded immediately. */
export function specialGoesToDiscard(discardCountIncreased: boolean): boolean {
  return discardCountIncreased;
}

export function specialDiscardAfterPlay(effect: SpecialEffectId | null): boolean {
  return effect !== 'attack_two' && effect !== 'attack_four';
}

export function uniqueHandDrop(
  prev: readonly { id: string; handCount: number }[] | null,
  next: readonly { id: string; handCount: number }[],
): string | null {
  if (prev === null) return null;
  const before = new Map(prev.map((player) => [player.id, player.handCount]));
  const dropped = next.filter(
    (player) => (before.get(player.id) ?? player.handCount) > player.handCount,
  );
  return dropped.length === 1 ? (dropped[0]?.id ?? null) : null;
}

export function pileSizedBox(container: FlightBox, width = 80, height = 112): FlightBox {
  return {
    left: container.left + (container.width - width) / 2,
    top: container.top + (container.height - height) / 2,
    width,
    height,
  };
}

export function reservedHiddenIds(
  locked: boolean,
  selection: {
    commentIds: readonly string[];
    keyboard: { instanceId: string } | null;
    floodId: string | null;
    pinId: string | null;
  } | null,
): string[] {
  if (!locked || selection === null) return [];
  const ids = [...selection.commentIds];
  if (selection.keyboard !== null) ids.push(selection.keyboard.instanceId);
  if (selection.floodId !== null) ids.push(selection.floodId);
  if (selection.pinId !== null) ids.push(selection.pinId);
  return ids;
}

/** Comment flights stay face down until the authoritative reveal. */
export function overlayFace(
  kind: 'comment' | 'special',
  face: FlightFace | null,
): FlightFace | null {
  if (kind === 'comment') return null;
  return face;
}

export function commentFlightIds(
  originIds: readonly string[] | null,
  submittedIds: readonly string[],
): string[] {
  if (originIds === null) return [];
  const origin = new Set(originIds);
  return submittedIds.filter((id) => origin.has(id));
}

/** Reserved comments stay in the engine hand; drop them from the visible fan so the rest recenter. */
export function visibleFanCards<T extends { instanceId: string }>(
  cards: readonly T[],
  hiddenIds: readonly string[],
): T[] {
  if (hiddenIds.length === 0) return [...cards];
  const hidden = new Set(hiddenIds);
  return cards.filter((card) => !hidden.has(card.instanceId));
}
