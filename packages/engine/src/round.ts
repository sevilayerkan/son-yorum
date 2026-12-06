import { discardCards, drawCards, openNextTweet } from './deck.js';
import type { GameEvent } from './events.js';
import { activeInTurnOrder, activePlayerIds, nextActiveAfter } from './players.js';
import type { CommandContext, GameState, Phase } from './types.js';

export function setPhase(
  state: GameState,
  phase: Phase,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.phase = phase;
  state.phaseStartedAt = context.now;
  events.push({ type: 'phaseChanged', phase });
}

export function startRound(
  state: GameState,
  starterId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.round += 1;
  state.voluntaryDrawUsedBy = [];
  state.selections = {};
  state.table = {};
  state.lastRoundResult = null;
  const tweetId = openNextTweet(state, events);
  const tweet = state.tweets[tweetId];
  if (tweet === undefined) throw new Error(`Unknown tweet ${tweetId}`);
  state.specialTurn = { roundStarterId: starterId, currentPlayerId: starterId, actedPlayerIds: [] };
  events.push({
    type: 'roundStarted',
    round: state.round,
    tweetContentId: tweet.contentId,
    starterId,
  });
  setPhase(state, 'SPECIAL_TURNS', context, events);
  events.push({ type: 'turnChanged', playerId: starterId });
}

/** Marks the current player as done and moves to the next one, or to comment selection. */
export function completeSpecialTurn(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  const turn = state.specialTurn;
  const current = turn.currentPlayerId;
  if (current === null) return;
  turn.actedPlayerIds.push(current);
  const next = nextActiveAfter(state, current, new Set(turn.actedPlayerIds));
  turn.currentPlayerId = next;
  if (next === null) {
    enterCommentSelection(state, context, events);
  } else {
    events.push({ type: 'turnChanged', playerId: next });
  }
}

function enterCommentSelection(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.selections = {};
  for (const playerId of activePlayerIds(state)) {
    state.selections[playerId] = { instanceIds: [], locked: false, passed: false };
  }
  setPhase(state, 'COMMENT_SELECTION', context, events);
}

/** Reveals all locked comments once every participant has locked or passed. */
export function revealIfSelectionComplete(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  const selections = Object.values(state.selections);
  if (!selections.every((selection) => selection.locked || selection.passed)) return;

  const entries: { playerId: string; cards: { instanceId: string; contentId: string }[] }[] = [];
  state.table = {};
  for (const playerId of activeInTurnOrder(state, state.specialTurn.roundStarterId)) {
    const selection = state.selections[playerId];
    const hand = state.hands[playerId];
    if (selection?.locked !== true || hand === undefined) continue;
    state.hands[playerId] = hand.filter((id) => !selection.instanceIds.includes(id));
    state.table[playerId] = [...selection.instanceIds];
    entries.push({
      playerId,
      cards: selection.instanceIds.map((instanceId) => ({
        instanceId,
        contentId: state.cards[instanceId]?.contentId ?? '',
      })),
    });
  }
  events.push({ type: 'commentsRevealed', entries });
  setPhase(state, 'DISCUSSION', context, events);
}

/**
 * Applies the round result: losers (or everyone, if there is no winner) draw as many cards as
 * they played, then all played cards are discarded so they cannot be drawn back immediately.
 */
export function resolveRound(
  state: GameState,
  winnerId: string | null,
  context: CommandContext,
  events: GameEvent[],
): void {
  const order = activeInTurnOrder(state, state.specialTurn.roundStarterId);
  for (const playerId of order) {
    const played = state.table[playerId];
    if (played === undefined || playerId === winnerId) continue;
    drawCards(state, playerId, played.length, 'replacement', events);
  }
  for (const playerId of order) {
    const played = state.table[playerId];
    if (played !== undefined) discardCards(state, played);
  }
  state.table = {};
  state.lastRoundResult = { winnerId };
  events.push(winnerId === null ? { type: 'noWinner' } : { type: 'winnerChosen', winnerId });

  for (const playerId of order) {
    if (state.hands[playerId]?.length === 0) finishPlayer(state, playerId, events);
  }

  if (activePlayerIds(state).length <= 1) {
    finishGame(state, context, events);
  } else {
    setPhase(state, 'ROUND_END', context, events);
  }
}

function finishPlayer(state: GameState, playerId: string, events: GameEvent[]): void {
  const player = state.players[playerId];
  if (player === undefined || player.status !== 'active') return;
  state.rankings.push(playerId);
  player.status = 'finished';
  player.rank = state.rankings.length;
  events.push({ type: 'playerFinished', playerId, rank: player.rank });
}

function finishGame(state: GameState, context: CommandContext, events: GameEvent[]): void {
  for (const playerId of activePlayerIds(state)) finishPlayer(state, playerId, events);
  state.specialTurn.currentPlayerId = null;
  setPhase(state, 'FINISHED', context, events);
  events.push({ type: 'gameFinished', rankings: [...state.rankings] });
}

export function startNextRound(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  const starter = nextActiveAfter(state, state.specialTurn.roundStarterId);
  if (starter === null) throw new Error('No active player to start the round');
  startRound(state, starter, context, events);
}
