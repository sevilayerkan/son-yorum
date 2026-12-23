import type { GameCommand, SpecialEffectId } from '@son-yorum/engine';
import type { BotDifficulty } from '@son-yorum/shared';
import type { BotCard, BotObservation, BotPlayer } from './observe.js';
import type { BotRng } from './rng.js';
import { clipGraphemes, relevance } from './text.js';

const TARGETED = new Set<SpecialEffectId>([
  'attack_two',
  'attack_four',
  'block',
  'dm',
  'shadow',
  'unfollow',
  'hacked',
  'note',
]);

function pick<T>(items: readonly T[], rng: BotRng): T | undefined {
  if (items.length === 0) return undefined;
  return items[rng.int(items.length)];
}

function pickBest<T>(items: readonly T[], score: (item: T) => number, rng: BotRng): T | undefined {
  if (items.length === 0) return undefined;
  let best = Number.NEGATIVE_INFINITY;
  const ranked = items.map((item) => {
    const value = score(item);
    if (value > best) best = value;
    return { item, value };
  });
  const ties = ranked.filter((row) => row.value === best);
  return ties[rng.int(ties.length)]?.item;
}

function commentsOf(obs: BotObservation): BotCard[] {
  return obs.hand.filter((card) => card.kind === 'comment');
}

function selfPlayer(obs: BotObservation): BotPlayer | undefined {
  return obs.players.find((player) => player.id === obs.selfId);
}

function resolvedEffect(obs: BotObservation, card: BotCard): SpecialEffectId | null {
  if (card.effectId === undefined) return null;
  if (card.effectId !== 'retweet') return card.effectId;
  if (obs.pendingAttack) return obs.pendingAttack.latestAttack;
  const memory = obs.retweetMemory;
  if (memory === null || memory === 'retweet' || memory === 'shield') return null;
  return memory;
}

function rivals(obs: BotObservation): BotPlayer[] {
  return obs.players.filter((player) => player.id !== obs.selfId && player.status === 'active');
}

function predictableTargets(obs: BotObservation, effect: SpecialEffectId): BotPlayer[] {
  return rivals(obs).filter((player) => {
    if (player.verified && TARGETED.has(effect)) return false;
    if (
      (effect === 'dm' || effect === 'hacked' || effect === 'unfollow') &&
      player.handCount === 0
    ) {
      return false;
    }
    if (effect === 'note' && player.selectionStatus !== 'locked') return false;
    if (effect === 'block' && player.blocked) return false;
    if (effect === 'shadow' && player.shadowBanned) return false;
    return true;
  });
}

function smallest(players: readonly BotPlayer[], rng: BotRng): BotPlayer | undefined {
  return pickBest(players, (player) => -player.handCount, rng);
}

function commentScore(obs: BotObservation, card: BotCard): number {
  return relevance(obs.tweet, card);
}

function keyboardText(obs: BotObservation, difficulty: BotDifficulty, rng: BotRng): string {
  const pool = obs.catalogComments;
  if (pool.length === 0) return 'bence de';
  if (difficulty === 'easy') return clipGraphemes(pick(pool, rng)?.text ?? 'bence de');
  const best = pickBest(pool, (comment) => relevance(obs.tweet, comment), rng);
  return clipGraphemes(best?.text ?? 'bence de');
}

function keyboardCard(obs: BotObservation): BotCard | undefined {
  return obs.hand.find((card) => {
    const effect = resolvedEffect(obs, card);
    return effect === 'keyboard' && obs.playableSpecialIds.includes(card.instanceId);
  });
}

function shouldCall(difficulty: BotDifficulty, rng: BotRng): boolean {
  if (difficulty === 'hard') return true;
  if (difficulty === 'normal') return rng.next() < 0.9;
  return rng.next() < 0.55;
}

function shouldReport(difficulty: BotDifficulty, rng: BotRng): boolean {
  if (difficulty === 'hard') return true;
  if (difficulty === 'normal') return rng.next() < 0.8;
  return rng.next() < 0.3;
}

function attackCommand(obs: BotObservation, difficulty: BotDifficulty, rng: BotRng): GameCommand {
  const actorId = obs.selfId;
  const accept: GameCommand = { type: 'respondAttack', actorId, action: 'accept' };
  const shield = obs.hand.find((card) => card.effectId === 'shield');
  const verified = obs.hand.find(
    (card) => card.effectId === 'verified' && obs.playableSpecialIds.includes(card.instanceId),
  );
  const verify: GameCommand | null =
    verified === undefined
      ? null
      : { type: 'respondAttack', actorId, action: 'verify', instanceId: verified.instanceId };
  const stack = obs.hand.find(
    (card) =>
      card.effectId === 'attack_two' ||
      card.effectId === 'attack_four' ||
      card.effectId === 'retweet',
  );
  const targets = obs.legalTargetIds
    .map((id) => obs.players.find((player) => player.id === id))
    .filter((player): player is BotPlayer => player !== undefined);
  const victim = smallest(targets, rng);
  const total = obs.pendingAttack?.total ?? 0;
  const ownCount = selfPlayer(obs)?.handCount ?? 0;

  if (difficulty === 'easy') {
    if (shield && rng.next() < 0.45) {
      return { type: 'respondAttack', actorId, action: 'shield', instanceId: shield.instanceId };
    }
    if (stack && victim && rng.next() < 0.4) {
      return {
        type: 'respondAttack',
        actorId,
        action: 'redirect',
        instanceId: stack.instanceId,
        targetId: victim.id,
      };
    }
    if (verify && rng.next() < 0.5) return verify;
    return accept;
  }

  const wantShield = difficulty === 'hard' ? total >= 4 || ownCount <= 3 : true;
  if (shield !== undefined && wantShield) {
    return { type: 'respondAttack', actorId, action: 'shield', instanceId: shield.instanceId };
  }
  if (stack && victim) {
    const better =
      difficulty === 'normal' ||
      victim.handCount < ownCount ||
      (obs.pendingAttack !== null && victim.id !== obs.pendingAttack.initiatorId);
    if (better) {
      return {
        type: 'respondAttack',
        actorId,
        action: 'redirect',
        instanceId: stack.instanceId,
        targetId: victim.id,
      };
    }
  }
  return verify ?? accept;
}

function confirmCommand(obs: BotObservation, difficulty: BotDifficulty, rng: BotRng): GameCommand {
  const actorId = obs.selfId;
  const cancel: GameCommand = { type: 'cancelChoice', actorId };
  const kind = obs.openChoice?.kind;
  const others = obs.hand.filter((card) => card.instanceId !== obs.openCardId);
  const commentOthers = others.filter((card) => card.kind === 'comment');
  if (kind === 'edit') {
    if (difficulty === 'easy') {
      const chosen = commentOthers.filter(() => rng.next() < 0.5).slice(0, 2);
      return { type: 'confirmChoice', actorId, cardIds: chosen.map((card) => card.instanceId) };
    }
    const ranked = [...commentOthers].sort((a, b) => commentScore(obs, a) - commentScore(obs, b));
    const count = difficulty === 'hard' && ranked.length > 0 ? Math.min(2, ranked.length) : 0;
    const hardPick = selfPlayer(obs);
    const take =
      difficulty === 'hard' && (hardPick?.handCount ?? 0) > 4
        ? ranked.slice(0, count)
        : ranked.slice(0, difficulty === 'normal' ? Math.min(1, ranked.length) : 0);
    return { type: 'confirmChoice', actorId, cardIds: take.map((card) => card.instanceId) };
  }
  if (kind === 'flood') {
    if (commentOthers.length < 2) return cancel;
    const pair =
      difficulty === 'easy'
        ? [...commentOthers].sort(() => rng.next() - 0.5).slice(0, 2)
        : [...commentOthers]
            .sort((a, b) => commentScore(obs, b) - commentScore(obs, a))
            .slice(0, 2);
    return { type: 'confirmChoice', actorId, cardIds: pair.map((card) => card.instanceId) };
  }
  if (kind === 'pin') {
    const card =
      difficulty === 'easy'
        ? pick(commentOthers, rng)
        : pickBest(commentOthers, (item) => commentScore(obs, item), rng);
    if (card === undefined) return cancel;
    return { type: 'confirmChoice', actorId, cardIds: [card.instanceId] };
  }
  if (kind === 'unfollow') {
    const effect = obs.openChoice?.effect ?? 'unfollow';
    const targets = predictableTargets(obs, effect).filter((player) =>
      obs.legalTargetIds.includes(player.id),
    );
    const legal =
      targets.length > 0
        ? targets
        : rivals(obs).filter((player) => obs.legalTargetIds.includes(player.id));
    const target = smallest(legal, rng);
    const gift =
      difficulty === 'hard'
        ? pickBest(others, (card) => -commentScore(obs, card), rng)
        : pick(others, rng);
    if (target === undefined || gift === undefined) return cancel;
    return {
      type: 'confirmChoice',
      actorId,
      targetId: target.id,
      cardIds: [gift.instanceId],
    };
  }
  const effect = obs.openChoice?.effect ?? 'attack_two';
  const predicted = predictableTargets(obs, effect).filter((player) =>
    obs.legalTargetIds.includes(player.id),
  );
  const pool =
    predicted.length > 0
      ? predicted
      : rivals(obs).filter((player) => obs.legalTargetIds.includes(player.id));
  const target = difficulty === 'easy' ? pick(pool, rng) : smallest(pool, rng);
  if (target === undefined) return cancel;
  return { type: 'confirmChoice', actorId, targetId: target.id };
}

function canSpendSpecial(obs: BotObservation, card: BotCard): boolean {
  if (!obs.playableSpecialIds.includes(card.instanceId)) return false;
  const effect = resolvedEffect(obs, card);
  // Outside an attack Linç Savar only finishes the hand as the last card, also under Gölge ban.
  if (effect === 'shield') return obs.hand.length === 1;
  if (selfPlayer(obs)?.shadowBanned === true) return false;
  if (effect === null) return card.effectId === 'retweet' && obs.hand.length === 1;
  if (effect === 'verified' && selfPlayer(obs)?.verified === true) return false;
  if (effect === 'flood') return commentsOf(obs).length >= 2;
  if (effect === 'pin') return commentsOf(obs).length >= 1;
  if (!TARGETED.has(effect)) return true;
  if (predictableTargets(obs, effect).length > 0) return true;
  return obs.hand.length === 1 && (effect === 'dm' || effect === 'hacked' || effect === 'unfollow');
}

function drawnPlayable(obs: BotObservation): boolean {
  const id = obs.drawnCardId;
  if (id === null) return false;
  const card = obs.hand.find((item) => item.instanceId === id);
  if (card === undefined) return false;
  if (card.kind === 'comment') return true;
  return canSpendSpecial(obs, card);
}

function drawCommand(obs: BotObservation, difficulty: BotDifficulty, rng: BotRng): GameCommand {
  const actorId = obs.selfId;
  const keep: GameCommand = { type: 'keepDrawn', actorId };
  const play: GameCommand = { type: 'playDrawn', actorId };
  if (!drawnPlayable(obs)) return keep;
  if (difficulty === 'easy') return rng.next() < 0.5 ? play : keep;
  const card = obs.hand.find((item) => item.instanceId === obs.drawnCardId);
  if (card?.kind === 'comment') {
    if (difficulty === 'hard') return play;
    return commentScore(obs, card) > 0 || rng.next() < 0.7 ? play : keep;
  }
  const effect = card === undefined ? null : resolvedEffect(obs, card);
  if (effect === 'shield') return keep;
  if (
    difficulty === 'hard' &&
    (effect === 'hacked' || effect === 'attack_two' || effect === 'attack_four')
  ) {
    return play;
  }
  return difficulty === 'normal' ? play : keep;
}

function pinCommand(obs: BotObservation, difficulty: BotDifficulty, rng: BotRng): GameCommand {
  const actorId = obs.selfId;
  const cards = obs.hand;
  const card =
    difficulty === 'easy'
      ? pick(cards, rng)
      : pickBest(cards, (item) => (item.kind === 'special' ? 2 : -commentScore(obs, item)), rng);
  const instanceId = card?.instanceId ?? cards[0]?.instanceId ?? '';
  return { type: 'pinDiscard', actorId, instanceId };
}

function specialCommand(obs: BotObservation, card: BotCard): GameCommand | null {
  if (!canSpendSpecial(obs, card)) return null;
  const effect = resolvedEffect(obs, card);
  if (effect === 'keyboard') {
    return {
      type: 'submitKeyboard',
      actorId: obs.selfId,
      instanceId: card.instanceId,
      text: 'yer tutucu',
    };
  }
  if (effect === 'flood' || effect === 'pin') return null;
  return { type: 'playSpecial', actorId: obs.selfId, instanceId: card.instanceId };
}

function scoreSpecial(obs: BotObservation, card: BotCard, difficulty: BotDifficulty): number {
  const effect = resolvedEffect(obs, card);
  if (effect === null) return -1;
  const own = selfPlayer(obs)?.handCount ?? obs.hand.length;
  const victim = smallest(predictableTargets(obs, effect), { next: () => 0, int: () => 0 });
  const smallestCount = victim?.handCount ?? 99;
  if (obs.hand.length === 1) return 30;
  switch (effect) {
    case 'attack_two':
    case 'attack_four':
      if (difficulty === 'hard') return 8 + Math.max(0, 6 - smallestCount);
      if (smallestCount >= own) return 0;
      return smallestCount === 1 ? 3 : 1;
    case 'block':
      return difficulty === 'hard' && smallestCount <= 3 ? 7 : 1;
    case 'shadow':
      return difficulty === 'hard' ? 3 : 1;
    case 'edit':
      return own >= 7 ? (difficulty === 'hard' ? 6 : 3) : 1;
    case 'hacked':
      if (smallestCount + 1 >= own) return 0;
      return difficulty === 'hard' ? 9 : own >= 8 ? 3 : 0;
    case 'dm':
      return smallestCount < own ? (difficulty === 'hard' ? 4 : 1) : 1;
    case 'unfollow':
      return difficulty === 'hard' && smallestCount <= 2 ? 6 : 1;
    case 'note':
      if (predictableTargets(obs, 'note').length === 0) return -1;
      return difficulty === 'hard' ? 5 : 1;
    case 'verified':
      return selfPlayer(obs)?.verified === true ? -1 : difficulty === 'hard' ? 4 : 1;
    case 'reverse':
      return 1;
    case 'trend':
      return difficulty === 'hard' &&
        obs.players.some((player) => player.selectionStatus === 'locked')
        ? 3
        : 0;
    case 'keyboard':
      return commentsOf(obs).every((comment) => commentScore(obs, comment) === 0)
        ? difficulty === 'hard'
          ? 6
          : 1
        : 1;
    case 'flood':
      return commentsOf(obs).length >= 2 ? 5 : -1;
    case 'pin':
      return commentsOf(obs).some((comment) => commentScore(obs, comment) > 0) ? 5 : 1;
    case 'shield':
      return -1;
    default:
      return 1;
  }
}

function playComment(
  obs: BotObservation,
  cards: BotCard[],
  flood: BotCard | undefined,
  pin: BotCard | undefined,
): GameCommand {
  const command: GameCommand = {
    type: 'playComment',
    actorId: obs.selfId,
    instanceIds: cards.map((card) => card.instanceId),
  };
  if (flood) return { ...command, floodId: flood.instanceId };
  if (pin) return { ...command, pinId: pin.instanceId };
  return command;
}

function turnCommand(
  obs: BotObservation,
  difficulty: BotDifficulty,
  rng: BotRng,
): GameCommand | null {
  const actorId = obs.selfId;
  const comments = commentsOf(obs);
  const playable = obs.hand.filter((card) => obs.playableSpecialIds.includes(card.instanceId));
  const draw: GameCommand = { type: 'drawCard', actorId };
  if (difficulty === 'easy') {
    const roll = rng.next();
    if (roll < 0.2 && playable.length > 0) {
      const card = pick(playable, rng);
      if (card) {
        const effect = resolvedEffect(obs, card);
        if (!canSpendSpecial(obs, card)) {
          // The rolled special cannot be completed. Fall through to a comment or a draw.
        } else if (effect === 'flood') {
          const pair = [comments[0], comments[1]].filter(
            (item): item is BotCard => item !== undefined,
          );
          if (pair.length === 2) return playComment(obs, pair, card, undefined);
        } else if (effect === 'pin' && comments[0]) {
          return playComment(obs, [comments[0]], undefined, card);
        } else if (effect === 'keyboard') {
          return {
            type: 'submitKeyboard',
            actorId,
            instanceId: card.instanceId,
            text: keyboardText(obs, difficulty, rng),
          };
        } else {
          const special = specialCommand(obs, card);
          if (special?.type === 'playSpecial') return special;
        }
      }
    }
    if (roll < 0.85 && comments[0]) {
      const card = pick(comments, rng);
      if (card) return playComment(obs, [card], undefined, undefined);
    }
    if (obs.allowedActions.includes('drawCard')) return draw;
    const fallback = pick(comments, rng);
    return fallback ? playComment(obs, [fallback], undefined, undefined) : null;
  }

  type Option = { command: GameCommand; score: number };
  const options: Option[] = [];
  for (const card of comments) {
    let score = commentScore(obs, card) * (difficulty === 'hard' ? 3 : 2) + 2;
    if (obs.hand.length === 1) score += difficulty === 'hard' ? 24 : 8;
    options.push({ command: playComment(obs, [card], undefined, undefined), score });
  }
  const flood = playable.find(
    (card) => resolvedEffect(obs, card) === 'flood' && canSpendSpecial(obs, card),
  );
  if (flood && comments.length >= 2) {
    const best = [...comments]
      .sort((a, b) => commentScore(obs, b) - commentScore(obs, a))
      .slice(0, 2);
    options.push({
      command: playComment(obs, best, flood, undefined),
      score: difficulty === 'hard' ? 8 : 3,
    });
  }
  const pin = playable.find(
    (card) => resolvedEffect(obs, card) === 'pin' && canSpendSpecial(obs, card),
  );
  const pinned = pickBest(comments, (card) => commentScore(obs, card), rng);
  if (pin && pinned) {
    options.push({
      command: playComment(obs, [pinned], undefined, pin),
      score: commentScore(obs, pinned) > 0 ? 7 : 2,
    });
  }
  const keys = keyboardCard(obs);
  if (keys) {
    options.push({
      command: {
        type: 'submitKeyboard',
        actorId,
        instanceId: keys.instanceId,
        text: keyboardText(obs, difficulty, rng),
      },
      score: scoreSpecial(obs, keys, difficulty),
    });
  }
  for (const card of playable) {
    const effect = resolvedEffect(obs, card);
    if (effect === 'flood' || effect === 'pin' || effect === 'keyboard') continue;
    if (effect === 'shield' && obs.hand.length > 1) continue;
    const command = specialCommand(obs, card);
    if (command?.type !== 'playSpecial') continue;
    options.push({ command, score: scoreSpecial(obs, card, difficulty) });
  }
  if (obs.allowedActions.includes('drawCard')) {
    const bestComment = comments.reduce((best, card) => Math.max(best, commentScore(obs, card)), 0);
    const drawScore =
      comments.length === 0
        ? 6
        : obs.hand.length === 1
          ? -5
          : bestComment > 0 || difficulty === 'normal'
            ? 0
            : 3;
    options.push({ command: draw, score: drawScore });
  }
  const chosen = pickBest(options, (option) => option.score, rng);
  return chosen?.command ?? (obs.allowedActions.includes('drawCard') ? draw : null);
}

/**
 * One legal command, or null when this bot should wait.
 * Difficulty changes which command is chosen. It does not change what the bot can see.
 * Scores are keyword and state heuristics, not an understanding of the joke.
 */
export function chooseBotCommand(
  obs: BotObservation,
  difficulty: BotDifficulty,
  rng: BotRng,
): GameCommand | null {
  const actorId = obs.selfId;
  if (obs.phase === 'FINISHED' || obs.phase === 'EVALUATION') return null;
  if (obs.pendingPinPlayerId === actorId && obs.allowedActions.includes('pinDiscard')) {
    return pinCommand(obs, difficulty, rng);
  }
  if (obs.pendingAttack?.targetId === actorId && obs.allowedActions.includes('respondAttack')) {
    return attackCommand(obs, difficulty, rng);
  }
  if (obs.openChoice?.playerId === actorId && obs.openChoice.kind === 'keyboard') {
    const instanceId = obs.openCardId;
    if (instanceId === null) return { type: 'cancelChoice', actorId };
    return {
      type: 'submitKeyboard',
      actorId,
      instanceId,
      text: keyboardText(obs, difficulty, rng),
    };
  }
  if (obs.openChoice?.playerId === actorId && obs.allowedActions.includes('confirmChoice')) {
    return confirmCommand(obs, difficulty, rng);
  }
  if (obs.allowedActions.includes('keepDrawn') || obs.allowedActions.includes('playDrawn')) {
    return drawCommand(obs, difficulty, rng);
  }
  if (obs.allowedActions.includes('callLast') && shouldCall(difficulty, rng)) {
    return { type: 'callLast', actorId };
  }
  if (
    obs.allowedActions.includes('reportLast') &&
    obs.reportableIds.length > 0 &&
    shouldReport(difficulty, rng)
  ) {
    const targets = obs.reportableIds
      .map((id) => obs.players.find((player) => player.id === id))
      .filter((player): player is BotPlayer => player !== undefined);
    const target = smallest(targets, rng);
    if (target) return { type: 'reportLast', actorId, targetId: target.id };
  }
  const myTurn =
    obs.phase === 'TURN' &&
    obs.currentPlayerId === actorId &&
    obs.allowedActions.some(
      (action) =>
        action === 'playComment' ||
        action === 'playSpecial' ||
        action === 'drawCard' ||
        action === 'submitKeyboard',
    );
  if (!myTurn) return null;
  return turnCommand(obs, difficulty, rng);
}
