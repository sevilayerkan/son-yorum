import { expect } from 'vitest';
import {
  SPECIAL_EFFECT_IDS,
  checkInvariants,
  cloneState,
  createGame,
  reduce,
  type ContentCatalog,
  type EngineErrorCode,
  type GameCommand,
  type GameEvent,
  type GameState,
  type SpecialEffectId,
  type StatusEffectType,
} from '../src/index.js';

/** Every special effect with `copies` copies each, plus plenty of comments. */
export function fullCatalog(copies = 4): ContentCatalog {
  const base = buildCatalog({ tweets: 20, comments: 200, specials: 0 });
  return {
    ...base,
    specials: SPECIAL_EFFECT_IDS.map((effectId) => ({
      id: effectId,
      type: 'special' as const,
      text: effectId,
      tags: [],
      effectId,
      copyCount: copies,
    })),
  };
}

/** Moves one card with the given effect (or a comment) from the draw pile into the hand. */
export function give(
  state: GameState,
  playerId: string,
  what: SpecialEffectId | 'comment',
): { state: GameState; id: string } {
  const next = cloneState(state);
  const index = next.drawPile.findIndex((id) => {
    const card = next.cards[id];
    return what === 'comment' ? card?.kind === 'comment' : card?.effectId === what;
  });
  const id = next.drawPile[index];
  if (id === undefined) throw new Error(`No ${what} left in draw pile`);
  next.drawPile.splice(index, 1);
  next.hands[playerId]?.push(id);
  return { state: next, id };
}

/** Keeps only `keep` in the player's hand; everything else goes to the discard pile. */
export function keepOnly(state: GameState, playerId: string, keep: string[]): GameState {
  const next = cloneState(state);
  const hand = next.hands[playerId] ?? [];
  next.discardPile.push(...hand.filter((id) => !keep.includes(id)));
  next.hands[playerId] = hand.filter((id) => keep.includes(id));
  return next;
}

export function commentsOf(state: GameState, playerId: string): string[] {
  return (state.hands[playerId] ?? []).filter((id) => state.cards[id]?.kind === 'comment');
}

export const NOW = 1_700_000_000_000;
export const ctx = { now: NOW };

export function buildCatalog(
  options: { tweets?: number; comments?: number; specials?: number } = {},
): ContentCatalog {
  const { tweets = 10, comments = 120, specials = 20 } = options;
  return {
    tweets: Array.from({ length: tweets }, (_, i) => ({
      id: `t${String(i)}`,
      type: 'tweet',
      text: `Tweet ${String(i)}`,
      tags: [],
    })),
    comments: Array.from({ length: comments }, (_, i) => ({
      id: `c${String(i)}`,
      type: 'comment',
      text: `Yorum ${String(i)}`,
      tags: [],
    })),
    specials:
      specials === 0
        ? []
        : [
            {
              id: 'shield',
              type: 'special',
              text: 'Linç Savar',
              tags: [],
              effectId: 'shield',
              copyCount: specials,
            },
          ],
  };
}

export function playerIds(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `p${String(i + 1)}`);
}

export function startGame(
  count: number,
  options: { seed?: number; catalog?: ContentCatalog } = {},
): GameState {
  const ids = playerIds(count);
  const result = createGame(
    {
      players: ids.map((id) => ({ id, nickname: `Oyuncu ${id}` })),
      ownerId: ids[0] ?? 'p1',
      catalog: options.catalog ?? buildCatalog(),
      seed: options.seed ?? 42,
    },
    ctx,
  );
  if (!result.ok) throw new Error(result.error.message);
  expect(checkInvariants(result.state)).toEqual([]);
  return result.state;
}

export function apply(state: GameState, command: GameCommand): GameState {
  return applyWithEvents(state, command).state;
}

export function applyWithEvents(
  state: GameState,
  command: GameCommand,
): { state: GameState; events: GameEvent[] } {
  const result = reduce(state, command, ctx);
  if (!result.ok) {
    throw new Error(`${command.type} by ${command.actorId} failed: ${result.error.code}`);
  }
  expect(checkInvariants(result.state)).toEqual([]);
  return { state: result.state, events: result.events };
}

export function expectRejected(
  state: GameState,
  command: GameCommand,
  code: EngineErrorCode,
): void {
  const before = JSON.stringify(state);
  const result = reduce(deepFreeze(state), command, ctx);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
  expect(JSON.stringify(state)).toBe(before);
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export function passAllSpecials(state: GameState): GameState {
  let current = state;
  const guard = current.seatOrder.length + 1;
  for (let step = 0; current.phase === 'SPECIAL_TURNS' && step < guard; step++) {
    const actorId = current.seatOrder.find((id) => {
      if (current.players[id]?.status !== 'active' || current.turn.actedPlayerIds.includes(id)) {
        return false;
      }
      return !current.statuses.some(
        (status) =>
          status.type === 'blocked' && status.playerId === id && status.round === current.round,
      );
    });
    if (actorId === undefined) throw new Error('No player left to pass');
    current = apply(current, { type: 'passSpecial', actorId });
  }
  return current;
}

export function firstComment(state: GameState, playerId: string): string {
  const id = state.hands[playerId]?.find((cardId) => state.cards[cardId]?.kind === 'comment');
  if (id === undefined) throw new Error(`${playerId} has no comment`);
  return id;
}

export function lockFirstComment(state: GameState, playerId: string): GameState {
  const selected = apply(state, {
    type: 'selectComment',
    actorId: playerId,
    instanceIds: [firstComment(state, playerId)],
  });
  return apply(selected, { type: 'lockComment', actorId: playerId });
}

export function passAllNotes(state: GameState): GameState {
  let current = state;
  while (current.phase === 'NOTE_WINDOW') {
    const actorId = current.turn.currentPlayerId;
    if (actorId === null) throw new Error('No current player');
    current = apply(current, { type: 'passNote', actorId });
  }
  return current;
}

/** Locks every selecting player's first comment; stops at the note window or discussion. */
export function lockAll(state: GameState): GameState {
  let current = state;
  for (const playerId of current.seatOrder) {
    if (current.phase !== 'COMMENT_SELECTION') break;
    const selection = current.selections[playerId];
    if (selection && !selection.locked && !selection.passed) {
      current = lockFirstComment(current, playerId);
    }
  }
  return current;
}

/** Passes specials, locks every active player's first comment and passes notes. */
export function playToDiscussion(state: GameState): GameState {
  const current = passAllNotes(lockAll(passAllSpecials(state)));
  expect(current.phase).toBe('DISCUSSION');
  return current;
}

/** Finishes the round without changing hands (everyone passes) and starts the next one. */
export function skipToNextRound(state: GameState): GameState {
  let current = passAllSpecials(state);
  for (const playerId of current.seatOrder) {
    if (current.phase === 'COMMENT_SELECTION' && current.selections[playerId]) {
      current = apply(current, { type: 'passComment', actorId: playerId });
    }
  }
  current = apply(current, { type: 'skipWinner', actorId: current.ownerId });
  return apply(current, { type: 'nextRound', actorId: current.ownerId });
}

export function withStatus(
  state: GameState,
  type: StatusEffectType,
  playerId: string,
  round = state.round,
): GameState {
  const next = cloneState(state);
  next.statuses.push({ type, playerId, round });
  return next;
}

export function handSize(state: GameState, playerId: string): number {
  return state.hands[playerId]?.length ?? 0;
}
