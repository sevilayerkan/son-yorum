import type { PlaySpecialCommand, RespondAttackCommand } from './commands.js';
import { availableDrawCount, discardCards, drawCards, openNextTweet } from './deck.js';
import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import { removeFromHand } from './phase.js';
import { isActive, isProtected, isShadowBanned, ownedCardCount } from './players.js';
import { randomInt } from './rng.js';
import { completeTurn, invalidateSelection, revealedEntry, settleSpecial } from './round.js';
import type { CardInstance, CommandContext, GameState, SpecialEffectId } from './types.js';

const SPECIAL_TURN_EFFECTS: ReadonlySet<SpecialEffectId> = new Set([
  'attack_two',
  'attack_four',
  'block',
  'edit',
  'dm',
  'trend',
  'shadow',
  'unfollow',
  'hacked',
  'verified',
  'reverse',
]);
const NOTE_WINDOW_EFFECTS: ReadonlySet<SpecialEffectId> = new Set(['note']);
const NOT_COPYABLE: ReadonlySet<SpecialEffectId> = new Set(['attack_four', 'shield', 'retweet']);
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

const ATTACK_ACTIONS: ReadonlySet<string> = new Set(['accept', 'redirect', 'shield']);

export const ATTACK_VALUE: Partial<Record<SpecialEffectId, number>> = {
  attack_two: 2,
  attack_four: 4,
};

export interface ResolvedPlay {
  card: CardInstance;
  effect: SpecialEffectId;
  viaRetweet: boolean;
}

export function cardInHand(
  state: GameState,
  playerId: string,
  instanceId: unknown,
): CardInstance | undefined {
  if (typeof instanceId !== 'string') return undefined;
  if (!(state.hands[playerId] ?? []).includes(instanceId)) return undefined;
  return state.cards[instanceId];
}

export function requireTarget(
  state: GameState,
  actorId: string,
  targetId: unknown,
): EngineError | undefined {
  if (typeof targetId !== 'string' || targetId === actorId || !isActive(state, targetId)) {
    return engineError('INVALID_TARGET', 'Invalid target');
  }
  if (isProtected(state, targetId)) {
    return engineError('TARGET_PROTECTED', 'Target is protected by Mavi tik');
  }
  return undefined;
}

/** Checks phase, turn, card and limits for playing a special, ignoring targets and payload. */
export function resolvePlayContext(
  state: GameState,
  actorId: string,
  instanceId: unknown,
): ResolvedPlay | EngineError {
  if (!isActive(state, actorId)) return engineError('PLAYER_NOT_ACTIVE', 'Player is not active');
  const card = cardInHand(state, actorId, instanceId);
  if (card === undefined) return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
  if (card.kind !== 'special' || card.effectId === undefined) {
    return engineError('INVALID_CARD', 'Not a special card');
  }

  let allowed: ReadonlySet<SpecialEffectId>;
  if (state.phase === 'SPECIAL_TURNS') {
    if (state.pendingAttack) return engineError('ATTACK_PENDING', 'An attack must be answered');
    allowed = SPECIAL_TURN_EFFECTS;
  } else if (state.phase === 'NOTE_WINDOW') {
    if (state.noteReselect) return engineError('NOTE_PENDING', 'A note is being resolved');
    allowed = NOTE_WINDOW_EFFECTS;
  } else {
    return engineError('INVALID_PHASE', 'Special cards cannot be played now');
  }
  if (state.phase === 'NOTE_WINDOW' && state.turn.currentPlayerId !== actorId) {
    return engineError('NOT_YOUR_TURN', 'It is not your turn');
  }

  let effect: SpecialEffectId = card.effectId;
  const viaRetweet = effect === 'retweet';
  if (viaRetweet) {
    if (state.lastEffect === null || NOT_COPYABLE.has(state.lastEffect)) {
      return engineError('NOTHING_TO_COPY', 'No copyable effect this round');
    }
    effect = state.lastEffect;
  }
  if (!allowed.has(effect)) {
    return engineError('CARD_NOT_PLAYABLE', 'This card cannot be played now');
  }
  if (isShadowBanned(state, actorId)) {
    return engineError('SHADOW_BANNED', 'Shadow banned players cannot play this card');
  }
  if (state.activeCardUsedBy.includes(actorId)) {
    return engineError('ACTIVE_LIMIT_REACHED', 'Active special card already used this round');
  }
  if (state.phase === 'SPECIAL_TURNS' && state.turn.actedPlayerIds.includes(actorId)) {
    return engineError('INVALID_PHASE', 'Special opportunity is already settled');
  }
  return { card, effect, viaRetweet };
}

function reservedIds(state: GameState, playerId: string): Set<string> {
  const selection = state.selections[playerId];
  if (selection === undefined || selection.passed) return new Set();
  return new Set(
    [
      selection.keyboard?.instanceId,
      selection.floodId,
      selection.pinId,
      ...selection.commentIds,
    ].filter((id): id is string => typeof id === 'string'),
  );
}

function requireOwnCards(
  state: GameState,
  command: PlaySpecialCommand,
  count: number,
  allowReserved = false,
): EngineError | undefined {
  const ids = command.cardIds;
  if (!Array.isArray(ids) || ids.length !== count || new Set(ids).size !== count) {
    return engineError('INVALID_SELECTION', `Choose exactly ${count} card(s)`);
  }
  const reserved = reservedIds(state, command.actorId);
  for (const id of ids) {
    if (id === command.instanceId || cardInHand(state, command.actorId, id) === undefined) {
      return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
    }
    if (!allowReserved && reserved.has(id)) {
      return engineError('INVALID_SELECTION', 'That card is part of your comment');
    }
  }
  return undefined;
}

export function validatePlayPayload(
  state: GameState,
  command: PlaySpecialCommand,
  play: ResolvedPlay,
): EngineError | undefined {
  const { actorId, targetId } = command;
  if (TARGETED.has(play.effect)) {
    const targetError = requireTarget(state, actorId, targetId);
    if (targetError) return targetError;
  }
  const target = targetId ?? '';
  switch (play.effect) {
    case 'edit':
      return requireOwnCards(state, command, 2);
    case 'unfollow':
      return requireOwnCards(state, command, 1, true);
    case 'dm': {
      const ownCards = (state.hands[actorId] ?? []).filter((id) => id !== command.instanceId);
      if (ownCards.length < 1 || (state.hands[target]?.length ?? 0) < 1) {
        return engineError('NOT_ENOUGH_CARDS', 'Both players need at least one card');
      }
      return undefined;
    }
    case 'hacked':
      return undefined;
    case 'note': {
      if (!Object.hasOwn(state.table, target)) {
        return engineError('INVALID_TARGET', 'Target has no revealed comment');
      }
      const entry = state.table[target];
      if (entry?.flood && !entry.commentIds.includes(command.noteCommentId ?? '')) {
        return engineError('INVALID_SELECTION', 'Choose which Flood comment to replace');
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/** A replacement exists, or the target can still try a draw; otherwise the note is moot. */
function beginNoteReselect(state: GameState, context: CommandContext, events: GameEvent[]): void {
  const pending = state.noteReselect;
  if (pending === null) return;
  const hasComment = (): boolean =>
    (state.hands[pending.targetId] ?? []).some((id) => state.cards[id]?.kind === 'comment');
  if (
    !hasComment() &&
    !state.voluntaryDrawUsedBy.includes(pending.targetId) &&
    availableDrawCount(state) > 0
  ) {
    state.voluntaryDrawUsedBy.push(pending.targetId);
    drawCards(state, pending.targetId, 1, 'voluntary', events);
  }
  if (!hasComment()) {
    events.push({ type: 'noteKept', playerId: pending.targetId });
    state.noteReselect = null;
    completeTurn(state, context, events);
  }
}

export function completeNoteReselect(
  state: GameState,
  instanceId: string,
  context: CommandContext,
  events: GameEvent[],
): void {
  const pending = state.noteReselect;
  const entry = pending ? state.table[pending.targetId] : undefined;
  if (pending === null || entry === undefined) return;
  removeFromHand(state, pending.targetId, [instanceId]);
  if (pending.replaceId === null) {
    entry.keyboardText = null;
    entry.commentIds = [instanceId];
  } else {
    entry.commentIds = entry.commentIds.map((id) => (id === pending.replaceId ? instanceId : id));
    discardCards(state, [pending.replaceId]);
  }
  events.push({
    type: 'commentReplaced',
    playerId: pending.targetId,
    entry: revealedEntry(state, pending.targetId, entry),
  });
  state.noteReselect = null;
  completeTurn(state, context, events);
}

function applyReverse(state: GameState, events: GameEvent[]): void {
  state.direction = state.direction === 1 ? -1 : 1;
  events.push({ type: 'directionChanged', direction: state.direction });
}

export function executePlay(
  state: GameState,
  command: PlaySpecialCommand,
  play: ResolvedPlay,
  context: CommandContext,
  events: GameEvent[],
): void {
  const { actorId } = command;
  const target = command.targetId ?? '';
  const cardId = play.card.instanceId;
  removeFromHand(state, actorId, [cardId]);
  state.activeCardUsedBy.push(actorId);
  state.lastEffect = play.effect;
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: play.effect,
    viaRetweet: play.viaRetweet,
    targetId: TARGETED.has(play.effect) ? target : null,
  });

  switch (play.effect) {
    case 'attack_two':
    case 'attack_four': {
      const total = ATTACK_VALUE[play.effect] ?? 0;
      state.pendingAttack = { initiatorId: actorId, targetId: target, total, cardIds: [cardId] };
      events.push({ type: 'attackChanged', initiatorId: actorId, targetId: target, total });
      settleSpecial(state, actorId, context, events);
      return;
    }
    case 'reverse':
      discardCards(state, [cardId]);
      applyReverse(state, events);
      settleSpecial(state, actorId, context, events);
      return;
    case 'note': {
      discardCards(state, [cardId]);
      const entry = state.table[target];
      state.noteReselect = {
        playedById: actorId,
        targetId: target,
        replaceId:
          entry?.keyboardText != null
            ? null
            : entry?.flood
              ? (command.noteCommentId ?? null)
              : (entry?.commentIds[0] ?? null),
      };
      beginNoteReselect(state, context, events);
      return;
    }
    case 'block':
    case 'shadow':
    case 'verified': {
      const type =
        play.effect === 'block'
          ? 'blocked'
          : play.effect === 'shadow'
            ? 'shadowBanned'
            : 'verified';
      const playerId = play.effect === 'verified' ? actorId : target;
      state.statuses.push({ type, playerId, round: state.round + 1 });
      events.push({ type: 'statusApplied', status: type, playerId, round: state.round + 1 });
      break;
    }
    case 'edit': {
      const replaced = command.cardIds ?? [];
      removeFromHand(state, actorId, replaced);
      drawCards(state, actorId, replaced.length, 'edit', events);
      discardCards(state, replaced);
      events.push({ type: 'cardsEdited', playerId: actorId, count: replaced.length });
      break;
    }
    case 'dm': {
      const mine = state.hands[actorId] ?? [];
      const theirs = state.hands[target] ?? [];
      const given = mine[randomInt(state, mine.length)];
      const taken = theirs[randomInt(state, theirs.length)];
      const mineHand = state.hands[actorId] ?? [];
      const theirHand = state.hands[target] ?? [];
      const i = given === undefined ? -1 : mineHand.indexOf(given);
      const j = taken === undefined ? -1 : theirHand.indexOf(taken);
      if (given !== undefined && taken !== undefined && i >= 0 && j >= 0) {
        if (reservedIds(state, actorId).has(given)) invalidateSelection(state, actorId);
        if (reservedIds(state, target).has(taken)) invalidateSelection(state, target);
        mineHand[i] = taken;
        theirHand[j] = given;
      }
      events.push({ type: 'randomCardsSwapped', playerId: actorId, targetId: target });
      break;
    }
    case 'trend': {
      const tweetId = openNextTweet(state, events);
      events.push({ type: 'tweetChanged', tweetContentId: state.tweets[tweetId]?.contentId ?? '' });
      break;
    }
    case 'unfollow': {
      const given = command.cardIds ?? [];
      if (given.some((id) => reservedIds(state, actorId).has(id))) {
        invalidateSelection(state, actorId);
      }
      removeFromHand(state, actorId, given);
      state.hands[target]?.push(...given);
      events.push({ type: 'cardGiven', fromId: actorId, toId: target });
      break;
    }
    case 'hacked': {
      invalidateSelection(state, actorId);
      invalidateSelection(state, target);
      const mine = state.hands[actorId] ?? [];
      state.hands[actorId] = state.hands[target] ?? [];
      state.hands[target] = mine;
      if (ownedCardCount(state, target) === 1) {
        state.lastCalls[target] = { status: 'called', openedPhaseSeq: state.phaseSeq };
      }
      events.push({ type: 'handsSwapped', playerId: actorId, targetId: target });
      break;
    }
    default:
      break;
  }
  discardCards(state, [cardId]);
  if (state.phase === 'SPECIAL_TURNS') settleSpecial(state, actorId, context, events);
  else completeTurn(state, context, events);
}

export function validateAttackResponse(
  state: GameState,
  command: RespondAttackCommand,
): EngineError | undefined {
  if (!isActive(state, command.actorId)) {
    return engineError('PLAYER_NOT_ACTIVE', 'Player is not active');
  }
  if (state.phase !== 'SPECIAL_TURNS' || state.pendingAttack === null) {
    return engineError('NO_PENDING_ATTACK', 'There is no attack to answer');
  }
  if (state.pendingAttack.targetId !== command.actorId) {
    return engineError('NOT_ATTACK_TARGET', 'Only the current target can answer');
  }
  if (!ATTACK_ACTIONS.has(command.action)) {
    return engineError('UNKNOWN_COMMAND', 'Unknown attack response');
  }
  if (command.action === 'accept') return undefined;
  const card = cardInHand(state, command.actorId, command.instanceId);
  if (card === undefined) return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
  if (command.action === 'shield') {
    return card.effectId === 'shield'
      ? undefined
      : engineError('INVALID_CARD', 'Linç Savar required');
  }
  if (card.effectId !== 'attack_two' && card.effectId !== 'attack_four') {
    return engineError('INVALID_CARD', 'Linç or Viral oldu required');
  }
  return requireTarget(state, command.actorId, command.targetId);
}

export function executeAttackResponse(
  state: GameState,
  command: RespondAttackCommand,
  context: CommandContext,
  events: GameEvent[],
): void {
  const attack = state.pendingAttack;
  if (attack === null) return;
  const { actorId } = command;

  if (command.action === 'redirect') {
    const card = cardInHand(state, actorId, command.instanceId);
    const effect = card?.effectId;
    const target = command.targetId ?? '';
    if (card === undefined || effect === undefined) return;
    removeFromHand(state, actorId, [card.instanceId]);
    attack.cardIds.push(card.instanceId);
    attack.total += ATTACK_VALUE[effect] ?? 0;
    attack.targetId = target;
    state.lastEffect = effect;
    events.push({
      type: 'specialPlayed',
      playerId: actorId,
      effectId: effect,
      viaRetweet: false,
      targetId: target,
    });
    events.push({
      type: 'attackChanged',
      initiatorId: attack.initiatorId,
      targetId: target,
      total: attack.total,
    });
    return;
  }

  if (command.action === 'shield') {
    const card = cardInHand(state, actorId, command.instanceId);
    if (card === undefined) return;
    removeFromHand(state, actorId, [card.instanceId]);
    attack.cardIds.push(card.instanceId);
    state.lastEffect = 'shield';
    events.push({ type: 'attackShielded', playerId: actorId });
  } else {
    drawCards(state, actorId, attack.total, 'attack', events);
    events.push({ type: 'attackAccepted', playerId: actorId, total: attack.total });
  }
  discardCards(state, attack.cardIds);
  state.pendingAttack = null;
  settleSpecial(state, attack.initiatorId, context, events);
}
