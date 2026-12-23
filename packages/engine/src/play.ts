import {
  discardCards,
  effectOf,
  giveDrawnCount,
  handOf,
  isComment,
  removeFromHand,
} from './deck.js';
import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import {
  advance,
  beginTweet,
  competitorCount,
  endTurn,
  finishEmptyHands,
  freezeTurn,
  graphemeLength,
  isTargeted,
  markPlayed,
  pickOne,
  remember,
  resumeAfter,
  returnSubmissionsForTrend,
  seatAfter,
  thawTurn,
  validTarget,
} from './flow.js';
import { CHOICE_MS, KEYBOARD_MS } from './lifecycle.js';
import { hasSubmission, isActive, isShadowed, withoutId } from './players.js';
import { randomInt } from './rng.js';
import type {
  AttackEffect,
  ChoiceKind,
  CommandContext,
  GameState,
  SpecialEffectId,
} from './types.js';

export const KEYBOARD_GRAPHEMES = 280;

const SUPPORT: ReadonlySet<SpecialEffectId> = new Set(['keyboard', 'flood', 'pin']);

export function attackValue(effect: AttackEffect): number {
  return effect === 'attack_four' ? 4 : 2;
}

export function choiceKind(effect: SpecialEffectId): ChoiceKind | null {
  switch (effect) {
    case 'attack_two':
    case 'attack_four':
    case 'block':
    case 'dm':
    case 'shadow':
    case 'hacked':
    case 'note':
    case 'trend':
      return null;
    case 'edit':
      return 'edit';
    case 'unfollow':
      return 'unfollow';
    case 'flood':
      return 'flood';
    case 'pin':
      return 'pin';
    default:
      return isTargeted(effect) ? 'target' : null;
  }
}

export function needsTarget(effect: SpecialEffectId): boolean {
  return (
    effect === 'attack_two' ||
    effect === 'attack_four' ||
    effect === 'block' ||
    effect === 'dm' ||
    effect === 'shadow' ||
    effect === 'hacked' ||
    effect === 'note' ||
    effect === 'unfollow'
  );
}

export function copiedEffect(state: GameState, duringAttack: boolean): SpecialEffectId | null {
  if (duringAttack && state.pendingAttack) return state.pendingAttack.latestAttack;
  const memory = state.retweetMemory;
  if (memory === null || memory === 'retweet' || memory === 'shield') return null;
  return memory;
}

export function busy(state: GameState): EngineError | undefined {
  if (state.phase !== 'TURN') return engineError('INVALID_PHASE', 'Not a turn');
  if (state.pendingAttack) return engineError('ATTACK_PENDING', 'Attack pending');
  if (state.choice || state.keyboard) return engineError('CHOICE_PENDING', 'Choice pending');
  if (state.drawDecision) return engineError('DRAW_DECISION_PENDING', 'Draw decision pending');
  return undefined;
}

export function requireTurn(state: GameState, actorId: string): EngineError | undefined {
  const blocked = busy(state);
  if (blocked) return blocked;
  if (state.turnPlayerId !== actorId) return engineError('NOT_YOUR_TURN', 'Not your turn');
  if (!isActive(state, actorId)) return engineError('PLAYER_NOT_ACTIVE', 'Not active');
  if (hasSubmission(state, actorId)) return engineError('SELECTION_LOCKED', 'Already submitted');
  return undefined;
}

function inHand(state: GameState, playerId: string, instanceId: string): boolean {
  return handOf(state, playerId).includes(instanceId);
}

export function targetError(reason: ReturnType<typeof validTarget>): EngineError {
  if (reason === 'protected') return engineError('TARGET_PROTECTED', 'Protected');
  return engineError('INVALID_TARGET', 'Invalid target');
}

function openChoiceWindow(state: GameState, now: number): void {
  freezeTurn(state, now);
  if (state.choiceWindowStartedAt === null) state.choiceWindowStartedAt = now;
}

function openKeyboardWindow(state: GameState, now: number): void {
  freezeTurn(state, now);
  if (state.keyboardWindowStartedAt === null) state.keyboardWindowStartedAt = now;
}

export function openSelector(
  state: GameState,
  actorId: string,
  instanceId: string,
  effect: SpecialEffectId,
  viaRetweet: boolean,
  kind: ChoiceKind,
  now: number,
): void {
  state.choice = { playerId: actorId, instanceId, effect, viaRetweet, kind };
  openChoiceWindow(state, now);
}

export function openKeyboardDraft(
  state: GameState,
  actorId: string,
  instanceId: string,
  viaRetweet: boolean,
  now: number,
): void {
  state.keyboard = { playerId: actorId, instanceId, viaRetweet, text: '' };
  openKeyboardWindow(state, now);
}

export function hasLegalTarget(
  state: GameState,
  actorId: string,
  effect: SpecialEffectId,
  context: CommandContext,
): boolean {
  return state.seatOrder.some((id) => validTarget(state, actorId, id, effect, context) === 'ok');
}

function commentsInHand(state: GameState, playerId: string, except: string): string[] {
  return handOf(state, playerId).filter((id) => id !== except && isComment(state, id));
}

/** Starts a special. Choices stay in the hand until confirm. Immediate effects spend the card. */
export function beginSpecial(
  state: GameState,
  actorId: string,
  instanceId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  if (!inHand(state, actorId, instanceId)) return engineError('CARD_NOT_IN_HAND', 'Not in hand');
  const cardEffect = effectOf(state, instanceId);
  if (cardEffect === null) return engineError('CARD_NOT_PLAYABLE', 'Not a special');
  const duringAttack = false;
  const viaRetweet = cardEffect === 'retweet';
  const effect = viaRetweet ? copiedEffect(state, duringAttack) : cardEffect;
  const lastCard = handOf(state, actorId).length === 1;
  if (effect === null) {
    if (!lastCard) return engineError('NOTHING_TO_COPY', 'Nothing to copy');
    removeFromHand(state, actorId, [instanceId]);
    discardCards(state, [instanceId]);
    markPlayed(state, 'retweet');
    endTurn(state, context, events);
    return undefined;
  }
  if (effect === 'shield') {
    if (!lastCard) return engineError('CARD_NOT_PLAYABLE', 'Reaction only');
    // Last card finishes regardless of type, also under Gölge ban, which allows Linç Savar.
    // With no attack there is nothing to cancel, so no defense resolves and permanent Retweet
    // memory stays as it was.
    removeFromHand(state, actorId, [instanceId]);
    discardCards(state, [instanceId]);
    markPlayed(state, 'shield');
    events.push({
      type: 'specialPlayed',
      playerId: actorId,
      effectId: 'shield',
      viaRetweet: false,
      targetId: null,
    });
    endTurn(state, context, events);
    return undefined;
  }
  if (isShadowed(state, actorId)) return engineError('SHADOW_BANNED', 'Shadow banned');
  if (effect === 'verified' && state.verified.includes(actorId)) {
    return engineError('CARD_NOT_PLAYABLE', 'Already verified');
  }
  if (effect === 'keyboard') {
    openKeyboardDraft(state, actorId, instanceId, viaRetweet, context.now);
    return undefined;
  }
  if (lastCard && (effect === 'dm' || effect === 'hacked' || effect === 'unfollow')) {
    removeFromHand(state, actorId, [instanceId]);
    discardCards(state, [instanceId]);
    markPlayed(state, viaRetweet ? 'retweet' : effect);
    events.push({
      type: 'specialPlayed',
      playerId: actorId,
      effectId: effect,
      viaRetweet,
      targetId: null,
    });
    // The transfer is skipped, so it did not resolve and Retweet memory stays as it was.
    endTurn(state, context, events);
    return undefined;
  }
  if (lastCard && needsTarget(effect) && !hasLegalTarget(state, actorId, effect, context)) {
    // Last card finishes regardless of type. With nobody to target, the effect is skipped,
    // so it did not resolve and permanent Retweet memory stays as it was.
    removeFromHand(state, actorId, [instanceId]);
    discardCards(state, [instanceId]);
    markPlayed(state, viaRetweet ? 'retweet' : effect);
    events.push({
      type: 'specialPlayed',
      playerId: actorId,
      effectId: effect,
      viaRetweet,
      targetId: null,
    });
    endTurn(state, context, events);
    return undefined;
  }
  if (needsTarget(effect) && !hasLegalTarget(state, actorId, effect, context)) {
    // Only the last card may finish without a target. Otherwise the card and turn stay put.
    return engineError('INVALID_TARGET', 'No legal target');
  }
  if (effect === 'flood' || effect === 'pin' || effect === 'edit' || effect === 'unfollow') {
    if (effect === 'flood' && commentsInHand(state, actorId, instanceId).length < 2 && !lastCard) {
      return engineError('NOT_ENOUGH_CARDS', 'Flood needs two comments');
    }
    if (effect === 'flood' && commentsInHand(state, actorId, instanceId).length < 2) {
      return engineError('NOT_ENOUGH_CARDS', 'Flood needs two comments');
    }
    if (effect === 'pin' && commentsInHand(state, actorId, instanceId).length < 1) {
      return engineError('NOT_ENOUGH_CARDS', 'Pin needs a comment');
    }
    const kind =
      effect === 'flood'
        ? 'flood'
        : effect === 'pin'
          ? 'pin'
          : effect === 'edit'
            ? 'edit'
            : 'unfollow';
    openSelector(state, actorId, instanceId, effect, viaRetweet, kind, context.now);
    return undefined;
  }
  if (needsTarget(effect)) {
    openSelector(state, actorId, instanceId, effect, viaRetweet, 'target', context.now);
    return undefined;
  }
  return applyImmediate(state, actorId, instanceId, effect, viaRetweet, context, events);
}

export function applyImmediate(
  state: GameState,
  actorId: string,
  instanceId: string,
  effect: SpecialEffectId,
  viaRetweet: boolean,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  removeFromHand(state, actorId, [instanceId]);
  discardCards(state, [instanceId]);
  markPlayed(state, viaRetweet ? 'retweet' : effect);
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: effect,
    viaRetweet,
    targetId: null,
  });
  if (effect === 'reverse') {
    state.direction = state.direction === 1 ? -1 : 1;
    events.push({ type: 'directionChanged', direction: state.direction });
    remember(state, 'reverse');
    const skip = competitorCount(state) === 2 ? 1 : 0;
    state.drawnCardId = null;
    state.drawDecision = null;
    if (finishEmptyHands(state, context, events)) return undefined;
    const from = state.turnPlayerId ?? actorId;
    advance(state, from, context, events, skip);
    return undefined;
  }
  if (effect === 'verified') {
    state.verified.push(actorId);
    events.push({
      type: 'statusApplied',
      status: 'verified',
      playerId: actorId,
      round: state.round,
    });
    remember(state, 'verified');
  } else if (effect === 'trend') {
    returnSubmissionsForTrend(state);
    remember(state, 'trend');
    if (finishEmptyHands(state, context, events)) return undefined;
    beginTweet(state, seatAfter(state, actorId), context, events);
    return undefined;
  }
  endTurn(state, context, events);
  return undefined;
}

export function confirmSelection(
  state: GameState,
  actorId: string,
  targetId: string | undefined,
  cardIds: readonly string[] | undefined,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const choice = state.choice;
  if (choice === null || choice.playerId !== actorId)
    return engineError('NO_OPEN_CHOICE', 'No choice');
  const ids = cardIds ?? [];
  if (choice.kind === 'target') {
    if (targetId === undefined) return engineError('INVALID_TARGET', 'Target required');
    return commitTarget(
      state,
      actorId,
      choice.instanceId,
      choice.effect,
      choice.viaRetweet,
      targetId,
      context,
      events,
    );
  }
  if (choice.kind === 'edit') {
    return commitEdit(state, actorId, choice.instanceId, choice.viaRetweet, ids, context, events);
  }
  if (choice.kind === 'unfollow') {
    const give = ids[0];
    if (targetId === undefined || give === undefined)
      return engineError('INVALID_SELECTION', 'Card and target');
    return commitUnfollow(
      state,
      actorId,
      choice.instanceId,
      choice.viaRetweet,
      targetId,
      give,
      context,
      events,
    );
  }
  if (choice.kind === 'flood') {
    if (ids.length !== 2) return engineError('INVALID_SELECTION', 'Two comments');
    return lockComments(state, actorId, ids, choice.instanceId, null, null, context, events);
  }
  if (ids.length !== 1 || ids[0] === undefined)
    return engineError('INVALID_SELECTION', 'One comment');
  return lockComments(state, actorId, [ids[0]], null, choice.instanceId, null, context, events);
}

function clearChoice(state: GameState): void {
  state.choice = null;
}

function commitTarget(
  state: GameState,
  actorId: string,
  instanceId: string,
  effect: SpecialEffectId,
  viaRetweet: boolean,
  targetId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const reason = validTarget(state, actorId, targetId, effect, context);
  if (reason !== 'ok') return targetError(reason);
  const lastCard = handOf(state, actorId).length === 1;
  clearChoice(state);
  if (effect === 'attack_two' || effect === 'attack_four') {
    return openAttack(state, actorId, instanceId, effect, targetId, viaRetweet, context, events);
  }
  removeFromHand(state, actorId, [instanceId]);
  discardCards(state, [instanceId]);
  markPlayed(state, viaRetweet ? 'retweet' : effect);
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: effect,
    viaRetweet,
    targetId,
  });
  if (effect === 'block') {
    state.blocks.push(targetId);
    events.push({
      type: 'statusApplied',
      status: 'blocked',
      playerId: targetId,
      round: state.round,
    });
  } else if (effect === 'shadow') {
    state.shadowBanned.push(targetId);
    events.push({
      type: 'statusApplied',
      status: 'shadowBanned',
      playerId: targetId,
      round: state.round,
    });
  } else if (effect === 'note') {
    const submission = state.submissions[targetId];
    if (submission === undefined) return engineError('INVALID_TARGET', 'No submission');
    if (isActive(state, targetId)) handOf(state, targetId).push(...submission.commentIds);
    else discardCards(state, submission.commentIds);
    discardCards(state, submission.supportIds);
    state.submissions = withoutId(state.submissions, targetId);
  } else if (effect === 'dm') {
    if (!lastCard) swapOne(state, actorId, targetId, events);
  } else if (effect === 'hacked') {
    if (!lastCard) swapHands(state, actorId, targetId, events);
  }
  if (!(lastCard && (effect === 'dm' || effect === 'hacked'))) remember(state, effect);
  endTurn(state, context, events);
  return undefined;
}

function swapOne(state: GameState, actorId: string, targetId: string, events: GameEvent[]): void {
  const mine = handOf(state, actorId);
  const theirs = handOf(state, targetId);
  if (mine.length === 0 || theirs.length === 0) return;
  const myCard = mine.splice(randomInt(state, mine.length), 1)[0];
  const theirCard = theirs.splice(randomInt(state, theirs.length), 1)[0];
  if (myCard !== undefined) theirs.push(myCard);
  if (theirCard !== undefined) mine.push(theirCard);
  events.push({ type: 'randomCardsSwapped', playerId: actorId, targetId });
}

function swapHands(state: GameState, actorId: string, targetId: string, events: GameEvent[]): void {
  const mine = [...handOf(state, actorId)];
  const theirs = [...handOf(state, targetId)];
  state.hands[actorId] = theirs;
  state.hands[targetId] = mine;
  events.push({ type: 'handsSwapped', playerId: actorId, targetId });
}

function commitEdit(
  state: GameState,
  actorId: string,
  instanceId: string,
  viaRetweet: boolean,
  cardIds: readonly string[],
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  if (cardIds.length > 2) return engineError('INVALID_SELECTION', 'At most two cards');
  const unique = [...new Set(cardIds)];
  if (unique.includes(instanceId) || unique.some((id) => !inHand(state, actorId, id))) {
    return engineError('CARD_NOT_IN_HAND', 'Edit cards');
  }
  const hand = handOf(state, actorId);
  const others = hand.filter((id) => id !== instanceId);
  const lone = others.length === 0;
  if (unique.length > 0 && lone) return engineError('INVALID_SELECTION', 'No other cards');
  clearChoice(state);
  removeFromHand(state, actorId, [instanceId, ...unique]);
  discardCards(state, [instanceId, ...unique]);
  markPlayed(state, viaRetweet ? 'retweet' : 'edit');
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: 'edit',
    viaRetweet,
    targetId: null,
  });
  if (unique.length > 0) {
    giveDrawnCount(state, actorId, unique.length, 'edit', events);
  }
  events.push({ type: 'cardsEdited', playerId: actorId, count: unique.length });
  // A lone last-card Edit replaces nothing, so it did not resolve.
  if (!lone) remember(state, 'edit');
  endTurn(state, context, events);
  return undefined;
}

function commitUnfollow(
  state: GameState,
  actorId: string,
  instanceId: string,
  viaRetweet: boolean,
  targetId: string,
  giveId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const reason = validTarget(state, actorId, targetId, 'unfollow', context);
  if (reason !== 'ok') return targetError(reason);
  if (giveId === instanceId || !inHand(state, actorId, giveId)) {
    return engineError('CARD_NOT_IN_HAND', 'Gift card');
  }
  const lastCard = handOf(state, actorId).length === 1;
  clearChoice(state);
  removeFromHand(state, actorId, [instanceId]);
  discardCards(state, [instanceId]);
  markPlayed(state, viaRetweet ? 'retweet' : 'unfollow');
  if (!lastCard) {
    removeFromHand(state, actorId, [giveId]);
    handOf(state, targetId).push(giveId);
    events.push({ type: 'cardGiven', fromId: actorId, toId: targetId });
  }
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: 'unfollow',
    viaRetweet,
    targetId,
  });
  if (!lastCard) remember(state, 'unfollow');
  endTurn(state, context, events);
  return undefined;
}

export function lockComments(
  state: GameState,
  actorId: string,
  commentIds: readonly string[],
  floodId: string | null,
  pinId: string | null,
  keyboard: { instanceId: string; text: string } | null,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  if (hasSubmission(state, actorId)) return engineError('SELECTION_LOCKED', 'Submitted');
  if (isShadowed(state, actorId) && (floodId || pinId || keyboard)) {
    return engineError('SHADOW_BANNED', 'Shadow banned');
  }
  if (floodId && pinId) return engineError('INVALID_SELECTION', 'Pin and flood');
  const supports: string[] = [];
  if (keyboard) {
    if (commentIds.length !== 0) return engineError('INVALID_SELECTION', 'Keyboard stands alone');
    const count = graphemeLength(keyboard.text.trim());
    if (count < 1 || count > KEYBOARD_GRAPHEMES) return engineError('INVALID_TEXT', 'Text length');
    if (!inHand(state, actorId, keyboard.instanceId))
      return engineError('CARD_NOT_IN_HAND', 'Keyboard');
    const effect = effectOf(state, keyboard.instanceId);
    const copied = effect === 'retweet' ? copiedEffect(state, false) : effect;
    if (copied !== 'keyboard') return engineError('CARD_NOT_PLAYABLE', 'Not keyboard');
    supports.push(keyboard.instanceId);
  } else if (floodId) {
    if (commentIds.length !== 2) return engineError('INVALID_SELECTION', 'Flood needs two');
    if (!inHand(state, actorId, floodId)) return engineError('CARD_NOT_IN_HAND', 'Flood');
    const effect = effectOf(state, floodId);
    const copied = effect === 'retweet' ? copiedEffect(state, false) : effect;
    if (copied !== 'flood') return engineError('CARD_NOT_PLAYABLE', 'Not flood');
    supports.push(floodId);
  } else if (commentIds.length !== 1) {
    return engineError('INVALID_SELECTION', 'One comment');
  }
  if (pinId) {
    if (!inHand(state, actorId, pinId)) return engineError('CARD_NOT_IN_HAND', 'Pin');
    const effect = effectOf(state, pinId);
    const copied = effect === 'retweet' ? copiedEffect(state, false) : effect;
    if (copied !== 'pin') return engineError('CARD_NOT_PLAYABLE', 'Not pin');
    supports.push(pinId);
  }
  const uniqueComments = [...new Set(commentIds)];
  if (uniqueComments.length !== commentIds.length)
    return engineError('INVALID_SELECTION', 'Duplicate');
  for (const id of uniqueComments) {
    if (!inHand(state, actorId, id) || !isComment(state, id)) {
      return engineError('CARD_NOT_IN_HAND', 'Comment');
    }
  }
  state.choice = null;
  state.keyboard = null;
  removeFromHand(state, actorId, [...uniqueComments, ...supports]);
  state.submissions[actorId] = {
    commentIds: uniqueComments,
    keyboardText: keyboard?.text.trim() ?? null,
    supportIds: supports,
    flood: floodId !== null,
    pinned: pinId !== null,
  };
  if (floodId) {
    markPlayed(state, 'flood');
    remember(state, 'flood');
  }
  if (pinId) {
    markPlayed(state, 'pin');
    remember(state, 'pin');
  }
  if (keyboard) {
    markPlayed(state, 'keyboard');
    remember(state, 'keyboard');
  }
  events.push({ type: 'commentLocked', playerId: actorId });
  endTurn(state, context, events);
  return undefined;
}

function openAttack(
  state: GameState,
  actorId: string,
  instanceId: string,
  effect: AttackEffect,
  targetId: string,
  viaRetweet: boolean,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  removeFromHand(state, actorId, [instanceId]);
  markPlayed(state, viaRetweet ? 'retweet' : effect);
  state.pendingAttack = {
    initiatorId: actorId,
    targetId,
    total: attackValue(effect),
    cardIds: [instanceId],
    resumeAfterId: actorId,
    latestAttack: effect,
  };
  state.attackStartedAt = context.now;
  state.drawDecision = null;
  state.drawnCardId = null;
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: effect,
    viaRetweet,
    targetId,
  });
  events.push({
    type: 'attackChanged',
    initiatorId: actorId,
    targetId,
    total: attackValue(effect),
  });
  finishEmptyHands(state, context, events);
  return undefined;
}

export function acceptAttack(state: GameState, context: CommandContext, events: GameEvent[]): void {
  const attack = state.pendingAttack;
  if (attack === null) return;
  const target = attack.targetId;
  const total = attack.total;
  const memory = attack.latestAttack;
  discardCards(state, attack.cardIds);
  state.pendingAttack = null;
  if (isActive(state, target)) giveDrawnCount(state, target, total, 'attack', events);
  remember(state, memory);
  events.push({ type: 'attackAccepted', playerId: target, total });
  resumeAfter(state, attack.resumeAfterId, context, events);
}

export function shieldAttack(
  state: GameState,
  actorId: string,
  instanceId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const attack = state.pendingAttack;
  if (attack === null) return engineError('NO_PENDING_ATTACK', 'No attack');
  if (!inHand(state, actorId, instanceId)) return engineError('CARD_NOT_IN_HAND', 'Shield');
  removeFromHand(state, actorId, [instanceId]);
  discardCards(state, [...attack.cardIds, instanceId]);
  state.pendingAttack = null;
  markPlayed(state, 'shield');
  events.push({ type: 'attackShielded', playerId: actorId });
  resumeAfter(state, attack.resumeAfterId, context, events);
  return undefined;
}

/**
 * Mavi tik as a reaction: protects the target for this tweet and passes the whole chain, unchanged,
 * to the next eligible seat in the current direction. With nobody eligible the chain is cancelled.
 * Neither outcome is a resolved chain, so Retweet memory is untouched here.
 */
export function verifyAttack(
  state: GameState,
  actorId: string,
  instanceId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const attack = state.pendingAttack;
  if (attack === null) return engineError('NO_PENDING_ATTACK', 'No attack');
  if (!inHand(state, actorId, instanceId)) return engineError('CARD_NOT_IN_HAND', 'Mavi tik');
  if (effectOf(state, instanceId) !== 'verified') {
    return engineError('CARD_NOT_PLAYABLE', 'Not Mavi tik');
  }
  removeFromHand(state, actorId, [instanceId]);
  discardCards(state, [instanceId]);
  markPlayed(state, 'verified');
  if (!state.verified.includes(actorId)) state.verified.push(actorId);
  let nextId: string | null = null;
  let cursor = actorId;
  for (let guard = 0; guard < state.seatOrder.length; guard++) {
    cursor = seatAfter(state, cursor);
    if (cursor === actorId) break;
    if (validTarget(state, actorId, cursor, attack.latestAttack, context) === 'ok') {
      nextId = cursor;
      break;
    }
  }
  events.push({
    type: 'specialPlayed',
    playerId: actorId,
    effectId: 'verified',
    viaRetweet: false,
    targetId: nextId,
  });
  events.push({ type: 'statusApplied', status: 'verified', playerId: actorId, round: state.round });
  if (nextId === null) {
    discardCards(state, attack.cardIds);
    state.pendingAttack = null;
    resumeAfter(state, attack.resumeAfterId, context, events);
    return undefined;
  }
  attack.targetId = nextId;
  state.attackStartedAt = context.now;
  events.push({
    type: 'attackChanged',
    initiatorId: attack.initiatorId,
    targetId: nextId,
    total: attack.total,
  });
  finishEmptyHands(state, context, events);
  return undefined;
}

export function redirectAttack(
  state: GameState,
  actorId: string,
  instanceId: string,
  targetId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const attack = state.pendingAttack;
  if (attack === null) return engineError('NO_PENDING_ATTACK', 'No attack');
  const cardEffect = effectOf(state, instanceId);
  if (cardEffect === null) return engineError('CARD_NOT_PLAYABLE', 'Not an attack');
  const effect: AttackEffect | null =
    cardEffect === 'attack_two' || cardEffect === 'attack_four'
      ? cardEffect
      : cardEffect === 'retweet'
        ? attack.latestAttack
        : null;
  if (effect === null) return engineError('CARD_NOT_PLAYABLE', 'Cannot stack');
  const reason = validTarget(state, actorId, targetId, effect, context);
  if (reason !== 'ok') return targetError(reason);
  if (!inHand(state, actorId, instanceId)) return engineError('CARD_NOT_IN_HAND', 'Stack card');
  removeFromHand(state, actorId, [instanceId]);
  attack.cardIds.push(instanceId);
  attack.total += attackValue(effect);
  attack.targetId = targetId;
  attack.latestAttack = effect;
  state.attackStartedAt = context.now;
  markPlayed(state, cardEffect);
  events.push({
    type: 'attackChanged',
    initiatorId: attack.initiatorId,
    targetId,
    total: attack.total,
  });
  finishEmptyHands(state, context, events);
  return undefined;
}

export function cancelOpen(
  state: GameState,
  actorId: string,
  now: number,
): EngineError | undefined {
  if (state.choice?.playerId === actorId) {
    state.choice = null;
    thawTurn(state, now);
    return undefined;
  }
  if (state.keyboard?.playerId === actorId) {
    state.keyboard = null;
    thawTurn(state, now);
    return undefined;
  }
  return engineError('NO_OPEN_CHOICE', 'Nothing to cancel');
}

export function randomConfirm(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const choice = state.choice;
  if (choice === null) return undefined;
  const actorId = choice.playerId;
  if (choice.kind === 'target') {
    const options = state.seatOrder.filter(
      (id) => validTarget(state, actorId, id, choice.effect, context) === 'ok',
    );
    const target = pickOne(state, options);
    if (target === null) {
      state.choice = null;
      thawTurn(state, context.now);
      return undefined;
    }
    return commitTarget(
      state,
      actorId,
      choice.instanceId,
      choice.effect,
      choice.viaRetweet,
      target,
      context,
      events,
    );
  }
  if (choice.kind === 'edit') {
    const others = handOf(state, actorId).filter((id) => id !== choice.instanceId);
    const count = others.length === 0 ? 0 : randomInt(state, Math.min(2, others.length) + 1);
    const picked: string[] = [];
    const pool = [...others];
    for (let i = 0; i < count; i++) {
      const id = pool.splice(randomInt(state, pool.length), 1)[0];
      if (id !== undefined) picked.push(id);
    }
    return commitEdit(
      state,
      actorId,
      choice.instanceId,
      choice.viaRetweet,
      picked,
      context,
      events,
    );
  }
  if (choice.kind === 'unfollow') {
    const cards = handOf(state, actorId).filter((id) => id !== choice.instanceId);
    const targets = state.seatOrder.filter(
      (id) => validTarget(state, actorId, id, 'unfollow', context) === 'ok',
    );
    const card = pickOne(state, cards);
    const target = pickOne(state, targets);
    if (card === null || target === null) {
      state.choice = null;
      thawTurn(state, context.now);
      return undefined;
    }
    return commitUnfollow(
      state,
      actorId,
      choice.instanceId,
      choice.viaRetweet,
      target,
      card,
      context,
      events,
    );
  }
  if (choice.kind === 'flood') {
    const comments = commentsInHand(state, actorId, choice.instanceId);
    if (comments.length < 2) {
      state.choice = null;
      thawTurn(state, context.now);
      return undefined;
    }
    const first = comments[randomInt(state, comments.length)];
    const rest = comments.filter((id) => id !== first);
    const second = rest[randomInt(state, rest.length)];
    if (first === undefined || second === undefined) return undefined;
    return lockComments(
      state,
      actorId,
      [first, second],
      choice.instanceId,
      null,
      null,
      context,
      events,
    );
  }
  const comments = commentsInHand(state, actorId, choice.instanceId);
  const comment = pickOne(state, comments);
  if (comment === null) {
    state.choice = null;
    thawTurn(state, context.now);
    return undefined;
  }
  return lockComments(state, actorId, [comment], null, choice.instanceId, null, context, events);
}

export function timeoutKeyboard(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const draft = state.keyboard;
  if (draft === null) return undefined;
  const count = graphemeLength(draft.text.trim());
  if (count >= 1 && count <= KEYBOARD_GRAPHEMES) {
    return lockComments(
      state,
      draft.playerId,
      [],
      null,
      null,
      { instanceId: draft.instanceId, text: draft.text },
      context,
      events,
    );
  }
  state.keyboard = null;
  endTurn(state, context, events);
  return undefined;
}

export { CHOICE_MS, KEYBOARD_MS, SUPPORT };
