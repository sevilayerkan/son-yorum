import {
  discardCards,
  giveDrawn,
  giveDrawnCount,
  handOf,
  openNextTweet,
  removeFromHand,
} from './deck.js';
import type { GameEvent } from './events.js';
import { INITIAL_COMMENTS, MAX_PLAYERS } from './limits.js';
import { SON_YORUM_MS } from './lifecycle.js';
import {
  activePlayerIds,
  clearTweetStatuses,
  isActive,
  isOnline,
  isVerified,
  owesComment,
  owingIds,
  withoutId,
} from './players.js';
import { randomInt } from './rng.js';
import type { CommandContext, GameState, Phase, SpecialEffectId } from './types.js';

const TARGETED: ReadonlySet<SpecialEffectId> = new Set([
  'attack_two',
  'attack_four',
  'block',
  'dm',
  'shadow',
  'unfollow',
  'hacked',
  'note',
]);

export function isTargeted(effect: SpecialEffectId): boolean {
  return TARGETED.has(effect);
}

export function graphemeLength(text: string): number {
  return Array.from(new Intl.Segmenter('tr', { granularity: 'grapheme' }).segment(text)).length;
}

export function setPhase(
  state: GameState,
  phase: Phase,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.phase = phase;
  state.phaseSeq += 1;
  state.phaseStartedAt = context.now;
  events.push({ type: 'phaseChanged', phase });
}

/** Records a resolved original effect. Shields and Retweet itself are never stored. */
export function remember(state: GameState, effect: SpecialEffectId): void {
  if (effect === 'retweet' || effect === 'shield') return;
  state.retweetMemory = effect;
}

export function markPlayed(state: GameState, effect: SpecialEffectId): void {
  state.lastPlayedEffect = effect;
}

function stepSeat(state: GameState, fromId: string, direction: 1 | -1): string {
  const index = state.seatOrder.indexOf(fromId);
  const count = state.seatOrder.length;
  const next = (index + direction + count) % count;
  return state.seatOrder[next] ?? fromId;
}

function nextSeat(state: GameState, fromId: string): string {
  return stepSeat(state, fromId, state.direction);
}

export function seatAfter(state: GameState, fromId: string): string {
  return nextSeat(state, fromId);
}

function canSitTurn(state: GameState, playerId: string, context: CommandContext): boolean {
  return owesComment(state, playerId) && isOnline(state, playerId, context);
}

export function assignRank(state: GameState, playerId: string, events: GameEvent[]): void {
  const player = state.players[playerId];
  if (player === undefined || player.rank !== null) return;
  player.rank = state.rankings.length + 1;
  player.placement = 'finish';
  state.rankings.push(playerId);
  events.push({ type: 'playerFinished', playerId, rank: player.rank });
}

/**
 * Single-player only. The human already has a natural rank. Everyone still holding cards
 * shares a place per hand size. This does not draw, penalize, or pretend they played out.
 */
function placeRemainingByCards(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  cancelAttack(state);
  state.choice = null;
  state.keyboard = null;
  state.drawDecision = null;
  state.drawnCardId = null;
  state.pin = null;
  const remaining = activePlayerIds(state)
    .map((id) => ({
      id,
      cards: handOf(state, id).length,
      seat: state.seatOrder.indexOf(id),
    }))
    .sort((a, b) => a.cards - b.cards || a.seat - b.seat);
  let index = 0;
  while (index < remaining.length) {
    const size = remaining[index]?.cards ?? 0;
    let end = index + 1;
    while (end < remaining.length && remaining[end]?.cards === size) end += 1;
    const rank = state.rankings.length + 1;
    for (let cursor = index; cursor < end; cursor += 1) {
      const id = remaining[cursor]?.id;
      if (id === undefined) continue;
      const player = state.players[id];
      if (player) {
        player.status = 'finished';
        player.rank = rank;
        player.placement = 'cards';
      }
      state.rankings.push(id);
      events.push({ type: 'placedByCards', playerId: id, rank, handCount: size });
      clearTweetStatuses(state, id);
    }
    index = end;
  }
  for (const id of [...state.leftPlayerIds].reverse()) assignRank(state, id, events);
  state.turnPlayerId = null;
  state.revealed = false;
  setPhase(state, 'FINISHED', context, events);
  events.push({ type: 'gameFinished', rankings: [...state.rankings] });
}

function cancelAttack(state: GameState): void {
  if (state.pendingAttack === null) return;
  discardCards(state, state.pendingAttack.cardIds);
  state.pendingAttack = null;
  state.attackStartedAt = null;
}

export function endGame(state: GameState, context: CommandContext, events: GameEvent[]): void {
  cancelAttack(state);
  state.choice = null;
  state.keyboard = null;
  state.drawDecision = null;
  state.drawnCardId = null;
  state.pin = null;
  const remaining = activePlayerIds(state);
  for (const id of remaining) {
    const player = state.players[id];
    if (player) player.status = 'finished';
    assignRank(state, id, events);
    clearTweetStatuses(state, id);
  }
  for (const id of [...state.leftPlayerIds].reverse()) assignRank(state, id, events);
  state.turnPlayerId = null;
  state.revealed = false;
  setPhase(state, 'FINISHED', context, events);
  events.push({ type: 'gameFinished', rankings: [...state.rankings] });
}

/** Ranks every active player whose hand is empty. Ends the game at one competitor. */
export function finishEmptyHands(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): boolean {
  let humanEmptied = false;
  for (const id of state.seatOrder) {
    if (!isActive(state, id) || handOf(state, id).length > 0) continue;
    const player = state.players[id];
    if (player) player.status = 'finished';
    assignRank(state, id, events);
    clearTweetStatuses(state, id);
    if (state.matchMode === 'single' && id === state.humanId) humanEmptied = true;
  }
  if (state.phase !== 'FINISHED' && humanEmptied && activePlayerIds(state).length > 0) {
    placeRemainingByCards(state, context, events);
    return true;
  }
  if (state.phase !== 'FINISHED' && activePlayerIds(state).length <= 1) {
    endGame(state, context, events);
    return true;
  }
  return state.phase === 'FINISHED';
}

export function giveTurn(
  state: GameState,
  playerId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.turnPlayerId = playerId;
  state.turnStartedAt = context.now;
  state.turnFrozenMs = null;
  state.choiceWindowStartedAt = null;
  state.keyboardWindowStartedAt = null;
  state.drawnCardId = null;
  state.drawDecision = null;
  events.push({ type: 'turnChanged', playerId });
}

/**
 * Walks to the next player who owes a comment and is connected.
 * A pending Engelle skip is consumed. If everyone who could play is blocked, those skips are
 * consumed and play continues.
 */
export function advance(
  state: GameState,
  fromId: string,
  context: CommandContext,
  events: GameEvent[],
  extraSkips = 0,
): void {
  if (state.phase !== 'TURN') return;
  const candidates: string[] = [];
  let cursor = fromId;
  for (let guard = 0; guard < state.seatOrder.length; guard++) {
    cursor = nextSeat(state, cursor);
    if (canSitTurn(state, cursor, context)) candidates.push(cursor);
  }
  if (candidates.length === 0) {
    state.turnPlayerId = null;
    resolveTweetIfReady(state, context, events);
    return;
  }
  const blocked = candidates.filter((id) => state.blocks.includes(id));
  if (blocked.length === candidates.length) {
    state.blocks = state.blocks.filter((id) => !blocked.includes(id));
  }
  let skips = extraSkips;
  cursor = fromId;
  for (let guard = 0; guard < state.seatOrder.length * 2; guard++) {
    cursor = nextSeat(state, cursor);
    if (!canSitTurn(state, cursor, context)) continue;
    if (state.blocks.includes(cursor)) {
      state.blocks = state.blocks.filter((id) => id !== cursor);
      continue;
    }
    if (skips > 0) {
      skips--;
      continue;
    }
    giveTurn(state, cursor, context, events);
    return;
  }
  state.turnPlayerId = null;
  resolveTweetIfReady(state, context, events);
}

export function endTurn(state: GameState, context: CommandContext, events: GameEvent[]): void {
  state.choice = null;
  state.keyboard = null;
  state.drawDecision = null;
  state.drawnCardId = null;
  if (finishEmptyHands(state, context, events)) return;
  if (state.phase !== 'TURN') return;
  const from = state.turnPlayerId ?? state.seatOrder[0];
  if (from === undefined) return;
  advance(state, from, context, events, 0);
}

export function resumeAfter(
  state: GameState,
  fromId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.attackStartedAt = null;
  if (finishEmptyHands(state, context, events)) return;
  if (state.phase !== 'TURN') return;
  state.turnPlayerId = fromId;
  advance(state, fromId, context, events, 0);
}

function clearTweetScope(state: GameState): void {
  state.submissions = {};
  state.excused = [];
  state.shadowBanned = [];
  state.verified = [];
  state.revealed = false;
  state.choice = null;
  state.keyboard = null;
  state.drawDecision = null;
  state.drawnCardId = null;
  state.pin = null;
}

function admitJoins(state: GameState, events: GameEvent[]): void {
  const staying = state.seatOrder.filter((id) => state.players[id]?.status !== 'left');
  while (state.pendingJoins.length > 0 && staying.length < MAX_PLAYERS) {
    const join = state.pendingJoins.shift();
    if (join === undefined) break;
    const existing = state.players[join.id];
    if (existing?.status === 'finished') continue;
    state.players[join.id] = {
      id: join.id,
      nickname: join.nickname,
      joinOrder: join.joinOrder,
      status: 'active',
      rank: null,
      placement: null,
    };
    state.hands[join.id] = [];
    state.seatOrder.push(join.id);
    staying.push(join.id);
    for (let i = 0; i < INITIAL_COMMENTS; i++)
      giveDrawn(state, join.id, 'comment', 'replacement', events);
    giveDrawn(state, join.id, 'special', 'replacement', events);
    events.push({ type: 'playerJoined', playerId: join.id });
  }
}

export function beginTweet(
  state: GameState,
  afterId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  clearTweetScope(state);
  admitJoins(state, events);
  const tweetId = openNextTweet(state, events);
  state.round += 1;
  const tweet = state.tweets[tweetId];
  events.push({
    type: 'roundStarted',
    round: state.round,
    tweetContentId: tweet?.contentId ?? tweetId,
    starterId: afterId,
  });
  events.push({ type: 'tweetChanged', tweetContentId: tweet?.contentId ?? tweetId });
  if (state.phase !== 'TURN') setPhase(state, 'TURN', context, events);
  if (finishEmptyHands(state, context, events)) return;
  const before = stepSeat(state, afterId, state.direction === 1 ? -1 : 1);
  advance(state, before, context, events, 0);
}

function openEvaluation(state: GameState, context: CommandContext, events: GameEvent[]): void {
  state.revealed = true;
  state.turnPlayerId = null;
  state.drawDecision = null;
  state.choice = null;
  state.keyboard = null;
  setPhase(state, 'EVALUATION', context, events);
  events.push({
    type: 'commentsRevealed',
    entries: Object.entries(state.submissions).map(([playerId, submission]) => ({
      playerId,
      cards: submission.commentIds.map((instanceId) => ({
        instanceId,
        contentId: state.cards[instanceId]?.contentId ?? instanceId,
      })),
      keyboardText: null,
      flood: submission.flood,
      pinned: submission.pinned,
    })),
  });
}

export function resolveTweetIfReady(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): void {
  if (state.phase !== 'TURN') return;
  if (state.pendingAttack || state.choice || state.keyboard || state.drawDecision) return;
  if (owingIds(state).length > 0) return;
  if (Object.keys(state.submissions).length === 0) {
    const from = state.turnPlayerId ?? state.seatOrder[0];
    if (from === undefined) return;
    beginTweet(state, nextSeat(state, from), context, events);
    return;
  }
  openEvaluation(state, context, events);
}

export function returnSubmissionsForTrend(state: GameState): void {
  for (const [playerId, submission] of Object.entries(state.submissions)) {
    if (isActive(state, playerId)) handOf(state, playerId).push(...submission.commentIds);
    else discardCards(state, submission.commentIds);
    discardCards(state, submission.supportIds);
  }
  state.submissions = {};
}

export function competitorCount(state: GameState): number {
  return activePlayerIds(state).length;
}

export function syncSonYorum(state: GameState, now: number, events: GameEvent[]): void {
  const next: GameState['sonYorum'] = {};
  for (const id of state.seatOrder) {
    if (!isActive(state, id) || handOf(state, id).length !== 1) continue;
    const current = state.sonYorum[id];
    if (current === undefined) {
      next[id] = { status: 'grace', openedAt: now, graceUntil: now + SON_YORUM_MS };
      events.push({ type: 'sonYorumOpened', playerId: id });
    } else next[id] = current;
  }
  state.sonYorum = next;
}

export function syncWait(state: GameState, now: number): void {
  const primary =
    state.pendingAttack !== null
      ? `attack:${state.pendingAttack.targetId}`
      : state.choice
        ? `choice:${state.choice.playerId}:${String(state.choiceWindowStartedAt)}`
        : state.keyboard
          ? `keyboard:${state.keyboard.playerId}`
          : state.drawDecision
            ? `draw:${state.drawDecision.instanceId}`
            : state.pin
              ? `pin:${state.pin.playerId}`
              : state.phase === 'EVALUATION'
                ? 'evaluation'
                : state.turnPlayerId
                  ? `turn:${state.turnPlayerId}:${String(state.round)}`
                  : `idle:${String(state.phaseSeq)}`;
  if (primary !== state.awaitKey) {
    state.awaitKey = primary;
    state.awaitStartedAt = now;
  }
}

export function freezeTurn(state: GameState, now: number): void {
  const budget = state.settings.timers.normalTurnMs;
  if (budget === null || state.turnFrozenMs !== null) return;
  state.turnFrozenMs = Math.max(0, budget - (now - state.turnStartedAt));
}

export function thawTurn(state: GameState, now: number): void {
  const budget = state.settings.timers.normalTurnMs;
  if (budget === null || state.turnFrozenMs === null) {
    state.turnFrozenMs = null;
    return;
  }
  state.turnStartedAt = now - (budget - state.turnFrozenMs);
  state.turnFrozenMs = null;
}

export function validTarget(
  state: GameState,
  actorId: string,
  targetId: string,
  effect: SpecialEffectId,
  context: CommandContext,
): 'ok' | 'self' | 'inactive' | 'offline' | 'protected' | 'empty' | 'unsubmitted' | 'stacked' {
  if (targetId === actorId) return 'self';
  if (!isActive(state, targetId)) return 'inactive';
  if (!isOnline(state, targetId, context)) return 'offline';
  if (isVerified(state, targetId)) return 'protected';
  if (effect === 'dm' && handOf(state, targetId).length === 0) return 'empty';
  if (effect === 'note' && state.submissions[targetId] === undefined) return 'unsubmitted';
  if (effect === 'block' && state.blocks.includes(targetId)) return 'stacked';
  if (effect === 'shadow' && state.shadowBanned.includes(targetId)) return 'stacked';
  return 'ok';
}

export function pickOne(state: GameState, ids: readonly string[]): string | null {
  if (ids.length === 0) return null;
  return ids[randomInt(state, ids.length)] ?? null;
}

export function discardSubmission(state: GameState, playerId: string): void {
  const submission = state.submissions[playerId];
  if (submission === undefined) return;
  discardCards(state, submission.commentIds);
  discardCards(state, submission.supportIds);
  state.submissions = withoutId(state.submissions, playerId);
}

export function discardZone(state: GameState, playerId: string): void {
  discardCards(state, handOf(state, playerId));
  state.hands[playerId] = [];
  discardSubmission(state, playerId);
}

export function loserDraws(
  state: GameState,
  playerId: string,
  count: number,
  events: GameEvent[],
): void {
  if (!isActive(state, playerId) || count <= 0) return;
  giveDrawnCount(state, playerId, count, 'replacement', events);
}

export function removeCard(state: GameState, playerId: string, instanceId: string): void {
  removeFromHand(state, playerId, [instanceId]);
}
