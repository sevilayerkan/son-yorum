import { describe, expect, it } from 'vitest';
import {
  autoActionFor,
  checkInvariants,
  reduce,
  toPrivateView,
  toPublicView,
  type ContentCatalog,
  type GameCommand,
  type GameState,
  type SpecialEffectId,
} from '../src/index.js';
import { randomInt } from '../src/rng.js';
import { buildCatalog, ctx, startGame } from './helpers.js';

const CATALOG_COPIES: Record<SpecialEffectId, number> = {
  attack_two: 8,
  attack_four: 2,
  shield: 8,
  block: 4,
  edit: 4,
  dm: 3,
  trend: 3,
  keyboard: 4,
  pin: 3,
  shadow: 4,
  retweet: 3,
  unfollow: 4,
  hacked: 2,
  note: 4,
  verified: 4,
  reverse: 3,
  flood: 3,
};

function catalogWithRealCounts(): ContentCatalog {
  const base = buildCatalog({ tweets: 100, comments: 240, specials: 0 });
  return {
    ...base,
    specials: Object.entries(CATALOG_COPIES).map(([effectId, copyCount]) => ({
      id: effectId,
      type: 'special' as const,
      text: effectId,
      tags: [],
      effectId: effectId as SpecialEffectId,
      copyCount,
    })),
  };
}

type Picker = { rngState: number };

function pick<T>(picker: Picker, items: readonly T[]): T | undefined {
  return items.length === 0 ? undefined : items[randomInt(picker, items.length)];
}

function effectOf(state: GameState, instanceId: string): SpecialEffectId | undefined {
  const effect = state.cards[instanceId]?.effectId;
  return effect === 'retweet' ? (state.lastEffect ?? undefined) : effect;
}

interface Policy {
  /** Allow voluntary draws and Son Yorum reports, which slow the game down. */
  noisy: boolean;
}

/** Builds candidate commands, including some with random (possibly invalid) payloads. */
function candidates(state: GameState, picker: Picker, policy: Policy): GameCommand[] {
  const options: GameCommand[] = [];
  const others = (id: string): string[] => state.seatOrder.filter((p) => p !== id);
  for (const playerId of state.seatOrder) {
    const view = toPrivateView(state, playerId);
    const hand = view.hand;
    const comments = hand.filter((c) => c.kind === 'comment').map((c) => c.instanceId);
    const byEffect = (effect: SpecialEffectId): string | undefined =>
      hand.find((c) => c.effectId === effect)?.instanceId;

    if (autoActionFor(state, playerId) !== null && randomInt(picker, 4) === 0) {
      options.push({ type: 'autoAct', actorId: playerId });
    }
    if (policy.noisy && playerId !== state.ownerId && randomInt(picker, 300) === 0) {
      options.push({ type: 'leaveGame', actorId: playerId });
    }

    for (const action of view.allowedActions) {
      switch (action) {
        case 'playSpecial':
          for (const instanceId of view.playableSpecialIds) {
            const effect = effectOf(state, instanceId);
            const rest = hand.map((c) => c.instanceId).filter((id) => id !== instanceId);
            const targetId =
              effect === 'note'
                ? pick(
                    picker,
                    Object.keys(state.table).filter((id) => id !== playerId),
                  )
                : pick(picker, others(playerId));
            const command: GameCommand = { type: 'playSpecial', actorId: playerId, instanceId };
            if (targetId !== undefined) command.targetId = targetId;
            if (effect === 'edit') command.cardIds = rest.slice(0, 2);
            if (effect === 'unfollow') command.cardIds = rest.slice(0, 1);
            const entry = targetId === undefined ? undefined : state.table[targetId];
            if (effect === 'note' && entry?.flood) {
              const choice = pick(picker, entry.commentIds);
              if (choice !== undefined) command.noteCommentId = choice;
            }
            options.push(command);
          }
          break;
        case 'respondAttack': {
          options.push({ type: 'respondAttack', actorId: playerId, action: 'accept' });
          const shield = byEffect('shield');
          if (shield) {
            options.push({
              type: 'respondAttack',
              actorId: playerId,
              action: 'shield',
              instanceId: shield,
            });
          }
          const attack = byEffect('attack_two') ?? byEffect('attack_four');
          const targetId = pick(picker, others(playerId));
          if (attack && targetId) {
            options.push({
              type: 'respondAttack',
              actorId: playerId,
              action: 'redirect',
              instanceId: attack,
              targetId,
            });
          }
          break;
        }
        case 'exchangeSpecial': {
          const special = pick(
            picker,
            hand.filter((c) => c.kind === 'special'),
          );
          if (special) {
            options.push({
              type: 'exchangeSpecial',
              actorId: playerId,
              instanceId: special.instanceId,
            });
          }
          break;
        }
        case 'selectComment': {
          const flood = byEffect('flood');
          const keyboard = byEffect('keyboard');
          const pin = byEffect('pin');
          const first = comments[0];
          if (first) {
            const command: GameCommand = {
              type: 'selectComment',
              actorId: playerId,
              instanceIds: [first],
            };
            if (pin && randomInt(picker, 2) === 0) command.pinId = pin;
            options.push(command);
          }
          if (flood && comments.length >= 2) {
            options.push({
              type: 'selectComment',
              actorId: playerId,
              instanceIds: comments.slice(0, 2),
              floodId: flood,
            });
          }
          if (keyboard) {
            options.push({
              type: 'selectComment',
              actorId: playerId,
              instanceIds: [],
              keyboard: { instanceId: keyboard, text: 'Benim yorumum' },
            });
          }
          break;
        }
        case 'reselectComment': {
          const comment = pick(picker, comments);
          if (comment)
            options.push({ type: 'reselectComment', actorId: playerId, instanceId: comment });
          break;
        }
        case 'pinDiscard': {
          const card = pick(picker, hand);
          if (card)
            options.push({ type: 'pinDiscard', actorId: playerId, instanceId: card.instanceId });
          break;
        }
        case 'reportLast': {
          const targetId = pick(picker, others(playerId));
          if (policy.noisy && targetId && randomInt(picker, 20) === 0) {
            options.push({ type: 'reportLast', actorId: playerId, targetId });
          }
          break;
        }
        case 'chooseWinner':
          for (const winnerId of Object.keys(state.table)) {
            options.push({ type: 'chooseWinner', actorId: playerId, winnerId });
          }
          break;
        case 'drawCard':
          if (policy.noisy && randomInt(picker, 3) === 0) {
            options.push({ type: action, actorId: playerId });
          }
          break;
        default:
          options.push({ type: action, actorId: playerId });
      }
    }
  }
  return options;
}

function play(
  seed: number,
  playerCount: number,
  maxSteps: number,
  policy: Policy,
  picker: Picker,
): GameState {
  let state = startGame(playerCount, { seed, catalog: catalogWithRealCounts() });
  for (let step = 0; step < maxSteps && state.phase !== 'FINISHED'; step++) {
    const options = candidates(state, picker, policy);
    expect(options.length, `stuck in ${state.phase}`).toBeGreaterThan(0);
    const command = pick(picker, options);
    if (command === undefined) break;
    const before = JSON.stringify(state);
    const result = reduce(state, command, ctx);
    if (!result.ok) {
      expect(JSON.stringify(state)).toBe(before);
      continue;
    }
    expect(checkInvariants(result.state), JSON.stringify(command)).toEqual([]);
    expect(result.state.version).toBe(state.version + 1);
    if (!['NOTE_WINDOW', 'DISCUSSION'].includes(result.state.phase)) {
      expect(toPublicView(result.state).revealedEntries).toEqual([]);
    }
    state = result.state;
  }
  return state;
}

describe('random play simulation', () => {
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))(
    'keeps every invariant through noisy random play, 2-16 players (seed %i)',
    (seed) => {
      const picker = { rngState: seed * 7919 };
      play(seed, 2 + randomInt(picker, 15), 1500, { noisy: true }, picker);
    },
  );

  it('plays small games to completion with full rankings', () => {
    let finished = 0;
    const seeds = Array.from({ length: 12 }, (_, i) => 100 + i);
    for (const seed of seeds) {
      const picker = { rngState: seed };
      const playerCount = 3 + (seed % 2);
      const state = play(seed, playerCount, 6000, { noisy: false }, picker);
      if (state.phase === 'FINISHED') {
        finished++;
        expect(state.rankings).toHaveLength(playerCount);
        expect(new Set(state.rankings).size).toBe(playerCount);
      }
    }
    expect(finished).toBeGreaterThanOrEqual(seeds.length / 2);
  }, 60_000);
});
