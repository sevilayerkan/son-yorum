import {
  createGame,
  reduce,
  SPECIAL_EFFECT_IDS,
  checkInvariants,
  type ContentCatalog,
  type GameCommand,
  type GameState,
  type SpecialEffectId,
} from '@son-yorum/engine';
import { describe, expect, it, vi } from 'vitest';
import {
  armBotSlot,
  botActionIsCurrent,
  botNicknames,
  chooseBotCommand,
  mulberry32,
  nextBotId,
  observeBot,
  pacedDelay,
  type BotContent,
} from '../src/index.js';

function catalog(): ContentCatalog {
  return {
    tweets: [
      { id: 'tweet-work', type: 'tweet', text: 'maaş zam iş yerinde', tags: ['work'] },
      { id: 'tweet-family', type: 'tweet', text: 'aile ev annem', tags: ['family'] },
    ],
    comments: Array.from({ length: 80 }, (_, index) => ({
      id: `comment-${String(index)}`,
      type: 'comment' as const,
      text: index % 2 === 0 ? 'maaş yine yetmedi işte' : 'annem yine evde sordu',
      tags: index % 2 === 0 ? ['work'] : ['family'],
    })),
    specials: SPECIAL_EFFECT_IDS.map((effectId) => ({
      id: effectId,
      type: 'special' as const,
      text: effectId,
      tags: [],
      effectId,
      copyCount: effectId === 'attack_four' ? 2 : 4,
    })),
  };
}

function contentOf(source: ContentCatalog): BotContent {
  const texts = new Map<string, { text: string; tags: readonly string[] }>();
  for (const item of [...source.comments, ...source.tweets, ...source.specials]) {
    texts.set(item.id, { text: item.text, tags: item.tags });
  }
  return {
    textOf(contentId: string) {
      return texts.get(contentId) ?? null;
    },
    comments: source.comments.map((comment) => ({ text: comment.text, tags: comment.tags })),
  };
}

function deal(players: number, seed = 3): GameState {
  const result = createGame(
    {
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${String(index + 1)}`,
        nickname: `Oyuncu ${String(index + 1)}`,
      })),
      ownerId: 'p1',
      humanId: 'p1',
      matchMode: 'single',
      catalog: catalog(),
      seed,
    },
    { now: 0 },
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

describe('bot observation', () => {
  it('hides other hands, the deck and unrevealed submissions', () => {
    const state = deal(3);
    const hidden = state.hands.p1 ?? [];
    const deck = [...state.drawPile];
    state.turnPlayerId = 'p1';
    const comment = hidden.find((id) => state.cards[id]?.kind === 'comment');
    if (comment === undefined) throw new Error('no comment');
    const locked = reduce(
      state,
      { type: 'playComment', actorId: 'p1', instanceIds: [comment] },
      { now: 1 },
    );
    if (!locked.ok) throw new Error(locked.error.code);
    const obs = observeBot(locked.state, 'p2', contentOf(catalog()));
    const visible = new Set<string>();
    const visit = (value: unknown): void => {
      if (typeof value === 'string') {
        visible.add(value);
        return;
      }
      if (Array.isArray(value)) {
        for (const item of value) visit(item);
        return;
      }
      if (value !== null && typeof value === 'object') {
        for (const item of Object.values(value)) visit(item);
      }
    };
    visit(obs);
    for (const id of hidden) {
      if (id === comment) continue;
      expect(visible.has(id)).toBe(false);
    }
    for (const id of deck) expect(visible.has(id)).toBe(false);
    expect(visible.has(comment)).toBe(false);
    expect(obs.hand.every((card) => (locked.state.hands.p2 ?? []).includes(card.instanceId))).toBe(
      true,
    );
    expect(obs.revealed).toEqual([]);
    expect(Object.hasOwn(obs, 'drawPile')).toBe(false);
    expect(obs.allowedActions.length).toBeGreaterThan(0);
  });
});

describe('bot decisions', () => {
  it('changes call rate by difficulty without changing the observation', () => {
    const state = deal(3);
    const keep = state.hands.p2?.[0];
    if (keep === undefined) throw new Error('empty');
    for (const id of state.hands.p2 ?? []) {
      if (id !== keep) state.discardPile.push(id);
    }
    state.hands.p2 = [keep];
    state.sonYorum.p2 = { status: 'grace', openedAt: 0, graceUntil: 10_000 };
    const obs = observeBot(state, 'p2', contentOf(catalog()));
    let easy = 0;
    let normal = 0;
    let hard = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const rng = () => mulberry32(seed);
      if (chooseBotCommand(obs, 'easy', rng())?.type === 'callLast') easy += 1;
      if (chooseBotCommand(obs, 'normal', rng())?.type === 'callLast') normal += 1;
      if (chooseBotCommand(obs, 'hard', rng())?.type === 'callLast') hard += 1;
    }
    expect(hard).toBe(40);
    expect(normal).toBeGreaterThan(easy);
    expect(easy).toBeLessThan(40);
  });

  it('never selects the winner', () => {
    const state = deal(3);
    state.phase = 'EVALUATION';
    const obs = observeBot(state, 'p2', contentOf(catalog()));
    expect(chooseBotCommand(obs, 'hard', mulberry32(1))).toBeNull();
  });

  it('never votes, even in an open vote', () => {
    const state = deal(3);
    state.phase = 'EVALUATION';
    state.vote = { round: 1, stage: 'voting', stageStartedAt: 0, ballots: {}, tiedIds: [] };
    expect(nextBotId(state, new Set(['p2', 'p3']))).toBeNull();
    const obs = observeBot(state, 'p2', contentOf(catalog()));
    expect(chooseBotCommand(obs, 'hard', mulberry32(1))).toBeNull();
    expect(JSON.stringify(obs)).not.toContain('ballots');
  });

  it('plays each special through the engine', () => {
    const source = catalog();
    const content = contentOf(source);
    for (const effect of SPECIAL_EFFECT_IDS) {
      const state = deal(3, 9);
      prepare(state, 'p2', effect);
      let guard = 0;
      let acted = false;
      while (guard < 4 && state.players.p2?.status === 'active') {
        const due = nextBotId(state, new Set(['p2']));
        if (due !== 'p2') break;
        const command = chooseBotCommand(
          observeBot(state, 'p2', content),
          'hard',
          mulberry32(effect.length + guard),
        );
        if (command === null) break;
        const result = reduce(state, command, { now: guard + 1 });
        expect(result.ok, `${effect} ${command.type}`).toBe(true);
        if (!result.ok) break;
        expect(checkInvariants(result.state), effect).toEqual([]);
        Object.assign(state, result.state);
        acted = true;
        guard += 1;
        if (
          state.turnPlayerId !== 'p2' &&
          state.choice === null &&
          state.keyboard === null &&
          state.pendingAttack?.targetId !== 'p2'
        ) {
          break;
        }
      }
      expect(acted, effect).toBe(true);
    }
  });
});

function prepare(state: GameState, botId: string, effect: SpecialEffectId): void {
  const comments = Object.values(state.cards)
    .filter((card) => card.kind === 'comment')
    .map((card) => card.instanceId);
  const special = Object.values(state.cards).find((card) => card.effectId === effect);
  if (special === undefined) throw new Error(effect);
  const hand = [comments[0], comments[1], special.instanceId].filter(
    (id): id is string => id !== undefined,
  );
  const taken = new Set(hand);
  const displaced: string[] = [];
  for (const id of Object.keys(state.hands)) {
    const kept: string[] = [];
    for (const card of state.hands[id] ?? []) {
      if (taken.has(card)) continue;
      if (id === botId) displaced.push(card);
      else kept.push(card);
    }
    state.hands[id] = kept;
  }
  state.drawPile = state.drawPile.filter((card) => !taken.has(card));
  state.discardPile = [...state.discardPile.filter((card) => !taken.has(card)), ...displaced];
  state.hands[botId] = hand;
  state.turnPlayerId = botId;
  state.phase = 'TURN';
  state.pendingAttack = null;
  state.choice = null;
  state.keyboard = null;
  state.drawDecision = null;
  state.drawnCardId = null;
  state.retweetMemory = effect === 'retweet' ? 'attack_two' : state.retweetMemory;
  if (effect === 'shield') {
    const attack = Object.values(state.cards).find((card) => card.effectId === 'attack_two');
    if (attack === undefined) throw new Error('attack');
    for (const id of Object.keys(state.hands)) {
      state.hands[id] = (state.hands[id] ?? []).filter((card) => card !== attack.instanceId);
    }
    state.drawPile = state.drawPile.filter((card) => card !== attack.instanceId);
    state.discardPile = state.discardPile.filter((card) => card !== attack.instanceId);
    state.pendingAttack = {
      initiatorId: 'p3',
      targetId: botId,
      total: 2,
      cardIds: [attack.instanceId],
      resumeAfterId: 'p3',
      latestAttack: 'attack_two',
    };
    state.attackStartedAt = 0;
  }
  if (effect === 'note') {
    const comment = state.hands.p1?.find((id) => state.cards[id]?.kind === 'comment');
    if (comment === undefined) throw new Error('note comment');
    state.hands.p1 = (state.hands.p1 ?? []).filter((id) => id !== comment);
    state.submissions.p1 = {
      commentIds: [comment],
      keyboardText: null,
      supportIds: [],
      flood: false,
      pinned: false,
    };
  }
}

describe('bot pacing', () => {
  it('stays inside the speed band and inside a deadline', () => {
    const rng = mulberry32(4);
    for (let index = 0; index < 20; index += 1) {
      expect(pacedDelay('fast', rng, null)).toBeGreaterThanOrEqual(250);
      expect(pacedDelay('fast', rng, null)).toBeLessThanOrEqual(500);
      expect(pacedDelay('normal', rng, null)).toBeGreaterThanOrEqual(600);
      expect(pacedDelay('slow', rng, 100)).toBeLessThanOrEqual(60);
    }
  });

  it('keeps a single armed timer and rejects a stale ticket', () => {
    vi.useFakeTimers();
    const slot = { token: 0, timer: null as ReturnType<typeof setTimeout> | null };
    let fires = 0;
    armBotSlot(slot, 25, () => {
      fires += 1;
    });
    armBotSlot(slot, 25, () => {
      fires += 1;
    });
    vi.advanceTimersByTime(30);
    expect(fires).toBe(1);
    expect(botActionIsCurrent(3, 4, 'bot', 'bot')).toBe(false);
    expect(botActionIsCurrent(4, 4, 'bot', 'other')).toBe(false);
    expect(botActionIsCurrent(4, 4, 'bot', 'bot')).toBe(true);
    vi.useRealTimers();
  });
});

describe('bot names', () => {
  it('skips the human nickname', () => {
    const names = botNicknames('Deniz', 3, mulberry32(1));
    expect(new Set(names).size).toBe(3);
    expect(names.some((name) => name.toLocaleLowerCase('tr') === 'deniz')).toBe(false);
  });
});

function liveEffect(state: GameState, instanceId: string): SpecialEffectId | null {
  const effect = state.cards[instanceId]?.effectId;
  if (effect === undefined) return null;
  if (effect !== 'retweet') return effect;
  const memory = state.retweetMemory;
  if (memory === null || memory === 'retweet' || memory === 'shield') return null;
  return memory;
}

function humanTarget(
  state: GameState,
  actorId: string,
  effect: SpecialEffectId,
): string | undefined {
  return state.seatOrder.find((id) => {
    if (id === actorId || state.players[id]?.status !== 'active') return false;
    if (state.verified.includes(id)) return false;
    if (effect === 'note' && state.submissions[id] === undefined) return false;
    if (
      (effect === 'dm' || effect === 'hacked' || effect === 'unfollow') &&
      (state.hands[id]?.length ?? 0) === 0
    ) {
      return false;
    }
    if (effect === 'block' && state.blocks.includes(id)) return false;
    if (effect === 'shadow' && state.shadowBanned.includes(id)) return false;
    return true;
  });
}

function humanConfirm(state: GameState, actorId: string): GameCommand {
  const choice = state.choice;
  if (choice === null || choice.playerId !== actorId) return { type: 'cancelChoice', actorId };
  const others = (state.hands[actorId] ?? []).filter((id) => id !== choice.instanceId);
  const comments = others.filter((id) => state.cards[id]?.kind === 'comment');
  if (choice.kind === 'edit') {
    const shields = others.filter((id) => state.cards[id]?.effectId === 'shield');
    const pool = shields.length > 0 ? shields : others;
    return { type: 'confirmChoice', actorId, cardIds: pool.slice(0, 2) };
  }
  if (choice.kind === 'flood') {
    const first = comments[0];
    const second = comments[1];
    if (first === undefined || second === undefined) return { type: 'cancelChoice', actorId };
    return { type: 'confirmChoice', actorId, cardIds: [first, second] };
  }
  if (choice.kind === 'pin') {
    const card = comments[0];
    if (card === undefined) return { type: 'cancelChoice', actorId };
    return { type: 'confirmChoice', actorId, cardIds: [card] };
  }
  const target = humanTarget(state, actorId, choice.effect);
  if (choice.kind === 'unfollow') {
    const shield = others.find((id) => state.cards[id]?.effectId === 'shield');
    const gift = shield ?? others[0];
    if (target === undefined || gift === undefined) return { type: 'cancelChoice', actorId };
    return { type: 'confirmChoice', actorId, targetId: target, cardIds: [gift] };
  }
  if (target === undefined) return { type: 'cancelChoice', actorId };
  return { type: 'confirmChoice', actorId, targetId: target };
}

/** Deterministic jury and turn driver used only by simulations. Production never auto-judges. */
function humanCommand(state: GameState): GameCommand | null {
  const actorId = 'p1';
  if (state.phase === 'FINISHED') return null;
  if (state.phase === 'EVALUATION') {
    const own = state.submissions[actorId]?.commentIds[0];
    const any = Object.values(state.submissions).flatMap((submission) => submission.commentIds)[0];
    const commentInstanceId = own ?? any;
    if (commentInstanceId === undefined) return null;
    return { type: 'chooseWinner', actorId, commentInstanceId };
  }
  if (state.pin?.playerId === actorId) {
    const instanceId = state.hands[actorId]?.[0];
    if (instanceId === undefined) return null;
    return { type: 'pinDiscard', actorId, instanceId };
  }
  if (state.pendingAttack?.targetId === actorId) {
    const shield = state.hands[actorId]?.find((id) => state.cards[id]?.effectId === 'shield');
    return shield === undefined
      ? { type: 'respondAttack', actorId, action: 'accept' }
      : { type: 'respondAttack', actorId, action: 'shield', instanceId: shield };
  }
  if (state.choice?.playerId === actorId) return humanConfirm(state, actorId);
  if (state.keyboard?.playerId === actorId) {
    return {
      type: 'submitKeyboard',
      actorId,
      instanceId: state.keyboard.instanceId,
      text: 'bence de',
    };
  }
  if (state.drawDecision?.playerId === actorId) {
    const drawnId = state.drawDecision.instanceId;
    const drawn = state.cards[drawnId];
    const hand = state.hands[actorId] ?? [];
    const comments = hand.filter((id) => state.cards[id]?.kind === 'comment');
    const waitingForFlood =
      hand.some((id) => liveEffect(state, id) === 'flood') && comments.length < 2;
    if (drawn?.kind === 'comment' && !waitingForFlood) return { type: 'playDrawn', actorId };
    if (
      liveEffect(state, drawnId) === 'edit' &&
      hand.some((id) => state.cards[id]?.effectId === 'shield')
    ) {
      return { type: 'playDrawn', actorId };
    }
    return { type: 'keepDrawn', actorId };
  }
  if (state.turnPlayerId !== actorId || state.phase !== 'TURN') return null;
  const hand = state.hands[actorId] ?? [];
  const comments = hand.filter((id) => state.cards[id]?.kind === 'comment');
  const comment = comments[0];
  const shadowed = state.shadowBanned.includes(actorId);
  const edit = hand.find((id) => liveEffect(state, id) === 'edit');
  const pin = hand.find((id) => liveEffect(state, id) === 'pin');
  const flood = hand.find((id) => liveEffect(state, id) === 'flood');
  if (
    !shadowed &&
    edit !== undefined &&
    hand.some((id) => state.cards[id]?.effectId === 'shield')
  ) {
    return { type: 'playSpecial', actorId, instanceId: edit };
  }
  if (!shadowed && pin !== undefined && comment !== undefined) {
    return { type: 'playComment', actorId, instanceIds: [comment], pinId: pin };
  }
  if (!shadowed && flood !== undefined && comments.length >= 2) {
    const first = comments[0];
    const second = comments[1];
    if (first !== undefined && second !== undefined) {
      return { type: 'playComment', actorId, instanceIds: [first, second], floodId: flood };
    }
  }
  if (flood !== undefined && comments.length < 2) {
    const bridge = hand.find(
      (id) => liveEffect(state, id) !== 'edit' && spendableSpecial(state, actorId, id),
    );
    if (bridge !== undefined) return playHumanSpecial(state, actorId, bridge);
    return { type: 'drawCard', actorId };
  }
  if (comment !== undefined) return { type: 'playComment', actorId, instanceIds: [comment] };
  const special = hand.find((id) => spendableSpecial(state, actorId, id));
  if (special !== undefined) return playHumanSpecial(state, actorId, special);
  return { type: 'drawCard', actorId };
}

function spendableSpecial(state: GameState, actorId: string, instanceId: string): boolean {
  const effect = liveEffect(state, instanceId);
  if (state.cards[instanceId]?.effectId === undefined || effect === 'shield') return false;
  if (state.shadowBanned.includes(actorId)) return false;
  if (effect === null) return (state.hands[actorId]?.length ?? 0) === 1;
  if (effect === 'flood' || effect === 'pin') return false;
  if (effect === 'verified' && state.verified.includes(actorId)) return false;
  if (effect === 'keyboard' || effect === 'reverse' || effect === 'trend' || effect === 'edit') {
    return true;
  }
  return (
    humanTarget(state, actorId, effect) !== undefined ||
    ((state.hands[actorId]?.length ?? 0) === 1 &&
      (effect === 'dm' || effect === 'hacked' || effect === 'unfollow'))
  );
}

function playHumanSpecial(state: GameState, actorId: string, instanceId: string): GameCommand {
  const effect = liveEffect(state, instanceId);
  if (effect === 'keyboard') {
    return { type: 'submitKeyboard', actorId, instanceId, text: 'bence de' };
  }
  return { type: 'playSpecial', actorId, instanceId };
}

describe('simulated matches', () => {
  it('finishes 100 seeded games without illegal actions', () => {
    const content = contentOf(catalog());
    const setups = [
      ...Array.from({ length: 25 }, (_, seed) => ({ seed, bots: 1 })),
      ...Array.from({ length: 25 }, (_, seed) => ({ seed: seed + 25, bots: 2 })),
      ...Array.from({ length: 25 }, (_, seed) => ({ seed: seed + 50, bots: 7 })),
      ...Array.from({ length: 25 }, (_, seed) => ({ seed: seed + 75, bots: 15 })),
    ];
    const failures: string[] = [];
    for (const setup of setups) {
      const players = setup.bots + 1;
      let state = deal(players, setup.seed + 1);
      const botIds = new Set(
        Array.from({ length: setup.bots }, (_, index) => `p${String(index + 2)}`),
      );
      const skipped = new Set<string>();
      let actions = 0;
      const limit = 1500;
      while (state.phase !== 'FINISHED' && actions < limit) {
        const due = nextBotId(state, botIds, skipped);
        const command = due
          ? chooseBotCommand(
              observeBot(state, due, content),
              'normal',
              mulberry32(setup.seed + actions),
            )
          : humanCommand(state);
        if (command === null) {
          if (due) {
            skipped.add(due);
            if (skipped.size > botIds.size) {
              failures.push(`seed ${String(setup.seed)} deadlock`);
              break;
            }
            continue;
          }
          failures.push(`seed ${String(setup.seed)} human stalled`);
          break;
        }
        const result = reduce(state, command, { now: actions + 1 });
        if (!result.ok) {
          failures.push(`seed ${String(setup.seed)} ${command.type} ${result.error.code}`);
          break;
        }
        const broken = checkInvariants(result.state);
        if (broken.length > 0) {
          failures.push(`seed ${String(setup.seed)} ${broken.join('; ')}`);
          break;
        }
        state = result.state;
        skipped.clear();
        actions += 1;
      }
      if (state.phase !== 'FINISHED') {
        const hands = state.seatOrder
          .map((id) => `${id}:${String(state.hands[id]?.length ?? 0)}`)
          .join(',');
        failures.push(
          `seed ${String(setup.seed)} limit ${String(actions)} bots ${String(setup.bots)} phase ${state.phase} turn ${state.turnPlayerId ?? '-'} hands ${hands}`,
        );
      }
      if (state.phase === 'FINISHED' && state.ownerId !== 'p1') {
        failures.push(`seed ${String(setup.seed)} jury moved`);
      }
    }
    expect(failures).toEqual([]);
  }, 30_000);
});

describe('bot Mavi tik reaction', () => {
  it('passes an attack on with Mavi tik, including as its last card', () => {
    for (const difficulty of ['normal', 'hard'] as const) {
      for (const lastCard of [false, true]) {
        const state = deal(3, 5);
        prepare(state, 'p2', 'verified');
        const verified = state.hands.p2?.find((id) => state.cards[id]?.effectId === 'verified');
        if (verified === undefined) throw new Error('verified');
        if (lastCard) {
          state.discardPile.push(...(state.hands.p2 ?? []).filter((id) => id !== verified));
          state.hands.p2 = [verified];
        }
        const attack = Object.values(state.cards).find((card) => card.effectId === 'attack_four');
        if (attack === undefined) throw new Error('attack');
        for (const id of Object.keys(state.hands)) {
          state.hands[id] = (state.hands[id] ?? []).filter((card) => card !== attack.instanceId);
        }
        state.drawPile = state.drawPile.filter((card) => card !== attack.instanceId);
        state.discardPile = state.discardPile.filter((card) => card !== attack.instanceId);
        state.turnPlayerId = 'p1';
        state.pendingAttack = {
          initiatorId: 'p1',
          targetId: 'p2',
          total: 4,
          cardIds: [attack.instanceId],
          resumeAfterId: 'p1',
          latestAttack: 'attack_four',
        };
        state.attackStartedAt = 0;
        const obs = observeBot(state, 'p2', contentOf(catalog()));
        expect(obs.playableSpecialIds).toContain(verified);
        const command = chooseBotCommand(obs, difficulty, mulberry32(9));
        expect(command).toEqual({
          type: 'respondAttack',
          actorId: 'p2',
          action: 'verify',
          instanceId: verified,
        });
        if (command === null) throw new Error('no command');
        const result = reduce(state, command, { now: 1 });
        if (!result.ok) throw new Error(result.error.code);
        expect(checkInvariants(result.state)).toEqual([]);
        expect(result.state.pendingAttack).toMatchObject({ targetId: 'p3', total: 4 });
        if (lastCard) {
          expect(result.state.players.p2?.status).toBe('finished');
          expect(result.state.players.p2?.rank).toBe(1);
        } else {
          expect(result.state.verified).toContain('p2');
        }
      }
    }
  });
});

describe('BUG-010: bot Linç Savar outside an attack', () => {
  it('finishes with Linç Savar as its last card and keeps it otherwise', () => {
    for (const difficulty of ['normal', 'hard'] as const) {
      for (const [lastCard, shadowed] of [
        [true, false],
        [true, true],
        [false, false],
        [false, true],
      ] as const) {
        const state = deal(3, 5);
        prepare(state, 'p2', 'shield');
        // prepare opens an attack on the shield holder. Close it so this is a normal turn.
        state.discardPile.push(...(state.pendingAttack?.cardIds ?? []));
        state.pendingAttack = null;
        state.attackStartedAt = null;
        const shield = state.hands.p2?.find((id) => state.cards[id]?.effectId === 'shield');
        if (shield === undefined) throw new Error('shield');
        if (lastCard) {
          state.discardPile.push(...(state.hands.p2 ?? []).filter((id) => id !== shield));
          state.hands.p2 = [shield];
        }
        state.turnPlayerId = 'p2';
        state.retweetMemory = 'reverse';
        if (shadowed) state.shadowBanned.push('p2');
        const obs = observeBot(state, 'p2', contentOf(catalog()));
        expect(obs.playableSpecialIds.includes(shield)).toBe(lastCard);
        const command = chooseBotCommand(obs, difficulty, mulberry32(9));
        if (command === null) throw new Error('no command');
        if (!lastCard) {
          expect(command).not.toMatchObject({ instanceId: shield });
          continue;
        }
        expect(command).toEqual({ type: 'playSpecial', actorId: 'p2', instanceId: shield });
        const result = reduce(state, command, { now: 1 });
        if (!result.ok) throw new Error(result.error.code);
        expect(checkInvariants(result.state)).toEqual([]);
        expect(result.state.players.p2?.status).toBe('finished');
        expect(result.state.retweetMemory).toBe('reverse');
      }
    }
  });
});
