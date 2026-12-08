import { expect } from 'vitest';
import {
  checkInvariants,
  cloneState,
  createGame,
  reduce,
  type ContentCatalog,
  type GameCommand,
  type GameState,
  type SpecialEffectId,
} from '../src/index.js';
import { SPECIAL_EFFECT_IDS } from '../src/types.js';

export function fullCatalog(copies = 4): ContentCatalog {
  return {
    tweets: Array.from({ length: 8 }, (_, index) => ({
      id: `tweet-${String(index)}`,
      type: 'tweet' as const,
      text: `Tweet ${String(index)}`,
      tags: [],
    })),
    comments: Array.from({ length: 80 }, (_, index) => ({
      id: `comment-${String(index)}`,
      type: 'comment' as const,
      text: `Yorum ${String(index)}`,
      tags: [],
    })),
    specials: SPECIAL_EFFECT_IDS.map((effectId) => ({
      id: effectId,
      type: 'special' as const,
      text: effectId,
      tags: [],
      effectId,
      copyCount: effectId === 'attack_four' ? 2 : copies,
    })),
  };
}

export function startGame(players = 3, seed = 1): GameState {
  const result = createGame(
    {
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${String(index + 1)}`,
        nickname: `Oyuncu ${String(index + 1)}`,
      })),
      ownerId: 'p1',
      catalog: fullCatalog(),
      seed,
    },
    { now: 0 },
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

export function apply(state: GameState, command: GameCommand, now = 1): GameState {
  const before = cloneState(state);
  const result = reduce(state, command, { now });
  expect(state).toEqual(before);
  if (!result.ok) throw new Error(result.error.code);
  expect(checkInvariants(result.state)).toEqual([]);
  return result.state;
}

export function fail(state: GameState, command: GameCommand, code: string): void {
  const before = cloneState(state);
  const result = reduce(state, command, { now: 1 });
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
  expect(state).toEqual(before);
}

export function card(
  state: GameState,
  playerId: string,
  effect: SpecialEffectId | 'comment',
): string {
  const id = state.hands[playerId]?.find((instanceId) => {
    const found = state.cards[instanceId];
    return effect === 'comment' ? found?.kind === 'comment' : found?.effectId === effect;
  });
  if (id === undefined) throw new Error(`missing ${effect} for ${playerId}`);
  return id;
}

/** Puts a card of `effect` into the hand, taking it from the draw pile when needed. */
export function give(
  state: GameState,
  playerId: string,
  effect: SpecialEffectId | 'comment',
): string {
  const next = cloneState(state);
  const existing = next.hands[playerId]?.find((instanceId) => {
    const found = next.cards[instanceId];
    return effect === 'comment' ? found?.kind === 'comment' : found?.effectId === effect;
  });
  if (existing !== undefined) return existing;
  const index = next.drawPile.findIndex((instanceId) => {
    const found = next.cards[instanceId];
    return effect === 'comment' ? found?.kind === 'comment' : found?.effectId === effect;
  });
  if (index < 0) throw new Error(`deck has no ${effect}`);
  const [id] = next.drawPile.splice(index, 1);
  if (id === undefined) throw new Error('missing card');
  next.hands[playerId]?.push(id);
  Object.assign(state, next);
  return id;
}
