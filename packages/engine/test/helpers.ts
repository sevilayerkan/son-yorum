import { expect } from 'vitest';
import {
  checkInvariants,
  createGame,
  reduce,
  type ContentCatalog,
  type EngineErrorCode,
  type GameCommand,
  type GameEvent,
  type GameState,
} from '../src/index.js';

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
  while (current.phase === 'SPECIAL_TURNS') {
    const actorId = current.specialTurn.currentPlayerId;
    if (actorId === null) throw new Error('No current player');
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

/** Passes specials and has every active player lock their first comment, reaching DISCUSSION. */
export function playToDiscussion(state: GameState): GameState {
  let current = passAllSpecials(state);
  for (const playerId of current.seatOrder) {
    if (current.selections[playerId] !== undefined) current = lockFirstComment(current, playerId);
  }
  expect(current.phase).toBe('DISCUSSION');
  return current;
}

export function handSize(state: GameState, playerId: string): number {
  return state.hands[playerId]?.length ?? 0;
}
