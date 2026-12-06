import { discardCards, drawCards, openNextTweet } from './deck.js';
import type { GameEvent, RevealedEntry } from './events.js';
import { admitPendingJoins } from './lifecycle.js';
import { removeFromHand, setPhase } from './phase.js';
import {
  isParticipant,
  nextActiveAfter,
  nextPlayerAfter,
  participantIds,
  playersInTurnOrder,
} from './players.js';
import type { CommandContext, GameState, TableEntry } from './types.js';

export function revealedEntry(
  state: GameState,
  playerId: string,
  entry: TableEntry,
): RevealedEntry {
  return {
    playerId,
    cards: entry.commentIds.map((instanceId) => ({
      instanceId,
      contentId: state.cards[instanceId]?.contentId ?? '',
    })),
    keyboardText: entry.keyboardText,
    flood: entry.flood,
    pinned: entry.pinned,
  };
}

/** Starts a sequential window at the round starter; returns false when nobody can take part. */
function beginWindow(state: GameState, events: GameEvent[]): boolean {
  const first = playersInTurnOrder(state, state.roundStarterId, (id) =>
    isParticipant(state, id),
  )[0];
  state.turn = { currentPlayerId: first ?? null, actedPlayerIds: [] };
  if (first === undefined) return false;
  events.push({ type: 'turnChanged', playerId: first });
  return true;
}

export function startRound(
  state: GameState,
  starterId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.round += 1;
  state.statuses = state.statuses.filter((status) => status.round >= state.round);
  state.voluntaryDrawUsedBy = [];
  state.activeCardUsedBy = [];
  state.lastEffect = null;
  state.pendingAttack = null;
  state.selections = {};
  state.table = {};
  state.noteReselect = null;
  state.pendingPinPlayerId = null;
  state.lastRoundResult = null;
  state.roundStarterId = starterId;
  const tweetId = openNextTweet(state, events);
  events.push({
    type: 'roundStarted',
    round: state.round,
    tweetContentId: state.tweets[tweetId]?.contentId ?? '',
    starterId,
  });
  setPhase(state, 'SPECIAL_TURNS', context, events);
  if (!beginWindow(state, events)) enterCommentSelection(state, context, events);
}

function moveToNextTurn(
  state: GameState,
  fromId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  const acted = state.turn.actedPlayerIds;
  const next = nextPlayerAfter(
    state,
    fromId,
    (id) => isParticipant(state, id) && !acted.includes(id),
  );
  state.turn.currentPlayerId = next;
  if (next !== null) {
    events.push({ type: 'turnChanged', playerId: next });
  } else if (state.phase === 'SPECIAL_TURNS') {
    enterCommentSelection(state, context, events);
  } else if (state.phase === 'NOTE_WINDOW') {
    setPhase(state, 'DISCUSSION', context, events);
  }
}

/** Ends the current player's turn in a sequential window and moves on. */
export function completeTurn(state: GameState, context: CommandContext, events: GameEvent[]): void {
  const current = state.turn.currentPlayerId;
  if (current === null) return;
  state.turn.actedPlayerIds.push(current);
  moveToNextTurn(state, current, context, events);
}

/** Passes the turn on when the player whose turn it is has just finished the game. */
export function skipFinishedCurrentPlayer(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  const waitingOnTurn =
    (state.phase === 'SPECIAL_TURNS' && state.pendingAttack === null) ||
    (state.phase === 'NOTE_WINDOW' && state.noteReselect === null);
  const current = state.turn.currentPlayerId;
  if (!waitingOnTurn || current === null || isParticipant(state, current)) return;
  moveToNextTurn(state, current, context, events);
}

function enterCommentSelection(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.turn = { currentPlayerId: null, actedPlayerIds: [] };
  state.selections = {};
  for (const playerId of participantIds(state)) {
    state.selections[playerId] = {
      commentIds: [],
      keyboard: null,
      floodId: null,
      pinId: null,
      locked: false,
      passed: false,
    };
  }
  setPhase(state, 'COMMENT_SELECTION', context, events);
  revealIfSelectionComplete(state, context, events);
}

function noteWindowNeeded(state: GameState): boolean {
  if (Object.keys(state.table).length === 0) return false;
  return participantIds(state).some((playerId) =>
    (state.hands[playerId] ?? []).some((id) => state.cards[id]?.effectId === 'note'),
  );
}

/** Reveals all locked entries once every participant has locked or passed. */
export function revealIfSelectionComplete(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  if (!Object.values(state.selections).every((s) => s.locked || s.passed)) return;

  const entries: RevealedEntry[] = [];
  state.table = {};
  const order = playersInTurnOrder(state, state.roundStarterId, (id) =>
    Object.hasOwn(state.selections, id),
  );
  for (const playerId of order) {
    const selection = state.selections[playerId];
    if (selection?.locked !== true) continue;
    const specialIds = [selection.keyboard?.instanceId, selection.floodId, selection.pinId].filter(
      (id): id is string => typeof id === 'string',
    );
    removeFromHand(state, playerId, [...selection.commentIds, ...specialIds]);
    const entry: TableEntry = {
      commentIds: [...selection.commentIds],
      keyboardText: selection.keyboard?.text ?? null,
      specialIds,
      flood: selection.floodId !== null,
      pinned: selection.pinId !== null,
    };
    state.table[playerId] = entry;
    entries.push(revealedEntry(state, playerId, entry));
  }
  events.push({ type: 'commentsRevealed', entries });

  if (noteWindowNeeded(state)) {
    setPhase(state, 'NOTE_WINDOW', context, events);
    if (beginWindow(state, events)) return;
  }
  setPhase(state, 'DISCUSSION', context, events);
}

/**
 * Applies the round result. Losers (everyone, if there is no winner) draw one card per comment
 * played, a keyboard comment counting as one; flood and pin cards are consumed. All drawing
 * happens before the played cards are discarded so they cannot be drawn back at once.
 */
export function resolveRound(
  state: GameState,
  winnerId: string | null,
  context: CommandContext,
  events: GameEvent[],
): void {
  const order = playersInTurnOrder(state, state.roundStarterId, (id) =>
    Object.hasOwn(state.table, id),
  );
  for (const playerId of order) {
    const entry = state.table[playerId];
    if (entry === undefined || playerId === winnerId) continue;
    const count = entry.commentIds.length + (entry.keyboardText === null ? 0 : 1);
    drawCards(state, playerId, count, 'replacement', events);
  }
  const winnerPinned = winnerId !== null && state.table[winnerId]?.pinned === true;
  for (const playerId of order) {
    const entry = state.table[playerId];
    if (entry) discardCards(state, [...entry.commentIds, ...entry.specialIds]);
  }
  state.table = {};
  state.lastRoundResult = { winnerId };
  events.push(winnerId === null ? { type: 'noWinner' } : { type: 'winnerChosen', winnerId });

  if (winnerId !== null && winnerPinned && (state.hands[winnerId]?.length ?? 0) > 0) {
    state.pendingPinPlayerId = winnerId;
    setPhase(state, 'RESOLUTION', context, events);
  } else {
    setPhase(state, 'ROUND_END', context, events);
  }
}

export function completePinDiscard(
  state: GameState,
  playerId: string,
  instanceId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  removeFromHand(state, playerId, [instanceId]);
  discardCards(state, [instanceId]);
  state.pendingPinPlayerId = null;
  events.push({ type: 'pinDiscarded', playerId });
  setPhase(state, 'ROUND_END', context, events);
}

export function startNextRound(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  admitPendingJoins(state, events);
  const starter = nextActiveAfter(state, state.roundStarterId);
  if (starter === null) throw new Error('No active player to start the round');
  startRound(state, starter, context, events);
}
