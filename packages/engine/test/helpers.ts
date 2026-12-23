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

/** One legal V1 command. Comment play is preferred so a simulation cannot stall on a chooser. */
export function legalStep(state: GameState): GameCommand | null {
  if (state.phase === 'FINISHED') return null;
  if (state.phase === 'EVALUATION' && state.vote?.stage === 'voting') {
    const ballots = state.vote.ballots;
    const voterId = state.seatOrder.find(
      (id) => state.players[id]?.status !== 'left' && !Object.hasOwn(ballots, id),
    );
    const own = voterId === undefined ? undefined : state.submissions[voterId]?.commentIds[0];
    const commentInstanceId =
      own ?? Object.values(state.submissions).flatMap((submission) => submission.commentIds)[0];
    if (voterId === undefined || commentInstanceId === undefined) return null;
    return { type: 'castVote', actorId: voterId, commentInstanceId };
  }
  if (state.phase === 'EVALUATION' && state.vote?.stage === 'tieBreak') {
    const commentInstanceId = state.vote.tiedIds[0];
    if (commentInstanceId === undefined) return null;
    return { type: 'chooseWinner', actorId: state.ownerId, commentInstanceId };
  }
  if (state.phase === 'EVALUATION') {
    const commentInstanceId = Object.values(state.submissions).flatMap((submission) => [
      ...submission.commentIds,
      ...submission.supportIds,
    ])[0];
    if (commentInstanceId === undefined) return null;
    return { type: 'chooseWinner', actorId: state.ownerId, commentInstanceId };
  }
  if (state.phase === 'PIN_BONUS' && state.pin) {
    const instanceId = state.hands[state.pin.playerId]?.[0];
    if (instanceId === undefined) return null;
    return { type: 'pinDiscard', actorId: state.pin.playerId, instanceId };
  }
  if (state.pendingAttack) {
    return { type: 'respondAttack', actorId: state.pendingAttack.targetId, action: 'accept' };
  }
  if (state.keyboard) return { type: 'cancelChoice', actorId: state.keyboard.playerId };
  if (state.choice) {
    if (state.choice.kind === 'edit') {
      return { type: 'confirmChoice', actorId: state.choice.playerId, cardIds: [] };
    }
    return { type: 'cancelChoice', actorId: state.choice.playerId };
  }
  if (state.drawDecision) return { type: 'keepDrawn', actorId: state.drawDecision.playerId };
  const actorId = state.turnPlayerId;
  if (actorId === null) return null;
  const comment = state.hands[actorId]?.find((id) => state.cards[id]?.kind === 'comment');
  if (comment !== undefined) return { type: 'playComment', actorId, instanceIds: [comment] };
  return { type: 'drawCard', actorId };
}
