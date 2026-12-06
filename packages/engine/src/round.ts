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
  ensureSelections(state);
  const tweetId = openNextTweet(state, events);
  events.push({
    type: 'roundStarted',
    round: state.round,
    tweetContentId: state.tweets[tweetId]?.contentId ?? '',
    starterId,
  });
  setPhase(state, 'SPECIAL_TURNS', context, events);
  state.turn = { currentPlayerId: null, actedPlayerIds: [] };
  if (participantIds(state).length === 0) enterCommentSelection(state, context, events);
}

/** Drops an unfinished comment for anyone who has left the round, so the window can close. */
function retireAbsentSelections(state: GameState): void {
  for (const [playerId, selection] of Object.entries(state.selections)) {
    if (!isParticipant(state, playerId) && !selection.locked && !selection.passed) {
      selection.passed = true;
    }
  }
}

/** Marks a special as played or passed. The hand does not rotate; the window ends when everyone has done one. */
export function settleSpecial(
  state: GameState,
  actorId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  if (state.phase !== 'SPECIAL_TURNS') return;
  if (!state.turn.actedPlayerIds.includes(actorId)) state.turn.actedPlayerIds.push(actorId);
  maybeCloseSpecials(state, context, events);
}

/** Closes the special window once nobody still in the round is waiting, including after a player leaves. */
export function maybeCloseSpecials(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  if (state.phase !== 'SPECIAL_TURNS' || state.pendingAttack !== null) return;
  retireAbsentSelections(state);
  const waiting = participantIds(state).some((id) => !state.turn.actedPlayerIds.includes(id));
  if (!waiting) enterCommentSelection(state, context, events);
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
  const waitingOnTurn = state.phase === 'NOTE_WINDOW' && state.noteReselect === null;
  const current = state.turn.currentPlayerId;
  if (!waitingOnTurn || current === null || isParticipant(state, current)) return;
  moveToNextTurn(state, current, context, events);
}

/** Creates the secret comment slot for a player who joined this window before the slot existed. */
export function ensureCommentSlot(
  state: GameState,
  playerId: string,
): GameState['selections'][string] {
  const existing = state.selections[playerId];
  if (existing) return existing;
  const created = blankSelection();
  state.selections[playerId] = created;
  return created;
}

function blankSelection(): GameState['selections'][string] {
  return {
    commentIds: [],
    keyboard: null,
    floodId: null,
    pinId: null,
    locked: false,
    passed: false,
  };
}

/**
 * Invalidates one hidden submission without touching the player's hand or per-round allowances.
 * Returns false when the player has no submitted/reserved comment to invalidate.
 */
export function invalidateSelection(state: GameState, playerId: string): boolean {
  const selection = state.selections[playerId];
  if (selection === undefined) return false;
  const hasSubmission =
    selection.locked ||
    selection.commentIds.length > 0 ||
    selection.keyboard !== null ||
    selection.floodId !== null ||
    selection.pinId !== null;
  if (!hasSubmission) return false;
  state.selections[playerId] = blankSelection();
  return true;
}

/** Opens a secret comment slot for everyone still in the round, without wiping a choice already made. */
function ensureSelections(state: GameState): void {
  for (const playerId of participantIds(state)) {
    state.selections[playerId] ??= blankSelection();
  }
}

function enterCommentSelection(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.turn = { currentPlayerId: null, actedPlayerIds: [] };
  ensureSelections(state);
  retireAbsentSelections(state);
  const pending = Object.values(state.selections).some(
    (selection) => !selection.locked && !selection.passed,
  );
  if (!pending) {
    revealSelections(state, context, events);
    return;
  }
  setPhase(state, 'COMMENT_SELECTION', context, events);
  revealSelections(state, context, events);
}

function noteWindowNeeded(state: GameState): boolean {
  if (Object.keys(state.table).length === 0) return false;
  return participantIds(state).some((playerId) =>
    (state.hands[playerId] ?? []).some((id) => state.cards[id]?.effectId === 'note'),
  );
}

/** Reveals locked comments once the special-card window is over and every comment is settled. */
export function revealIfSelectionComplete(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  if (state.phase !== 'COMMENT_SELECTION') return;
  revealSelections(state, context, events);
}

function revealSelections(state: GameState, context: CommandContext, events: GameEvent[]): void {
  retireAbsentSelections(state);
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
