import { discardCards } from './deck.js';
import type { GameEvent } from './events.js';
import { refreshAwait } from './lifecycle.js';
import { setPhase } from './phase.js';
import { activeInTurnOrder, activePlayerIds, isActive, ownedCardCount } from './players.js';
import {
  maybeCloseSpecials,
  revealIfSelectionComplete,
  skipFinishedCurrentPlayer,
} from './round.js';
import type { CommandContext, GameState } from './types.js';

function finishPlayer(state: GameState, playerId: string, events: GameEvent[]): void {
  const player = state.players[playerId];
  if (player === undefined || player.status !== 'active') return;
  state.rankings.push(playerId);
  player.status = 'finished';
  player.rank = state.rankings.length;
  events.push({ type: 'playerFinished', playerId, rank: player.rank });
}

function finishGame(state: GameState, context: CommandContext, events: GameEvent[]): void {
  for (const playerId of activeInTurnOrder(state, state.roundStarterId)) {
    finishPlayer(state, playerId, events);
  }
  for (const playerId of [...state.leftPlayerIds].reverse()) {
    const player = state.players[playerId];
    if (player === undefined) continue;
    state.rankings.push(playerId);
    player.rank = state.rankings.length;
  }
  state.pendingJoins = [];
  for (const entry of Object.values(state.table)) {
    discardCards(state, [...entry.commentIds, ...entry.specialIds]);
  }
  state.table = {};
  if (state.pendingAttack) discardCards(state, state.pendingAttack.cardIds);
  state.pendingAttack = null;
  state.noteReselect = null;
  state.pendingPinPlayerId = null;
  state.turn = { currentPlayerId: null, actedPlayerIds: [] };
  setPhase(state, 'FINISHED', context, events);
  events.push({ type: 'gameFinished', rankings: [...state.rankings] });
}

/** Opens, expires and clears "Son Yorum!" windows based on current card counts. */
function updateLastCalls(state: GameState): void {
  for (const [playerId, record] of Object.entries(state.lastCalls)) {
    if (!isActive(state, playerId) || ownedCardCount(state, playerId) !== 1) {
      Reflect.deleteProperty(state.lastCalls, playerId);
    } else if (record.status === 'pending' && state.phaseSeq > record.openedPhaseSeq) {
      record.status = 'expired';
    }
  }
  for (const playerId of activePlayerIds(state)) {
    if (ownedCardCount(state, playerId) === 1 && !Object.hasOwn(state.lastCalls, playerId)) {
      state.lastCalls[playerId] = { status: 'pending', openedPhaseSeq: state.phaseSeq };
    }
  }
}

/**
 * Runs after every accepted command: players without cards finish (the acting player first, then
 * in turn order), the game ends when at most one active player is left, and Son Yorum windows are
 * refreshed.
 */
export function settle(
  state: GameState,
  actorId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  if (state.phase !== 'FINISHED') {
    const order = [actorId, ...activeInTurnOrder(state, state.roundStarterId)];
    for (const playerId of order) {
      if (isActive(state, playerId) && ownedCardCount(state, playerId) === 0) {
        finishPlayer(state, playerId, events);
      }
    }
    if (activePlayerIds(state).length <= 1) {
      finishGame(state, context, events);
      state.lastCalls = {};
    } else {
      skipFinishedCurrentPlayer(state, context, events);
      maybeCloseSpecials(state, context, events);
      revealIfSelectionComplete(state, context, events);
      updateLastCalls(state);
    }
  }
  refreshAwait(state, context.now);
}
