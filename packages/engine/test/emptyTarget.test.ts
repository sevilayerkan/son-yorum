import { describe, expect, it } from 'vitest';
import { cloneState, reduce, toPrivateView, type GameState } from '../src/index.js';
import { apply, fail, give, startGame } from './helpers.js';

function actorOf(state: GameState): string {
  if (state.turnPlayerId === null) throw new Error('no turn');
  return state.turnPlayerId;
}

function othersOf(state: GameState, id: string): string[] {
  return state.seatOrder.filter((seat) => seat !== id && state.players[seat]?.status === 'active');
}

const TARGETED = [
  'attack_two',
  'attack_four',
  'block',
  'shadow',
  'dm',
  'hacked',
  'unfollow',
] as const;

describe('BUG-007: a non-last targeted special with no legal target', () => {
  it('is not playable and is rejected without spending the card or the turn', () => {
    for (const effect of TARGETED) {
      for (const viaRetweet of [false, true]) {
        const state = startGame(3, 7);
        const actor = actorOf(state);
        for (const id of othersOf(state, actor)) state.verified.push(id);
        if (viaRetweet) state.retweetMemory = effect;
        const instanceId = give(state, actor, viaRetweet ? 'retweet' : effect);
        give(state, actor, 'comment');
        expect((state.hands[actor] ?? []).length).toBeGreaterThan(1);

        expect(toPrivateView(state, actor).playableSpecialIds).not.toContain(instanceId);
        fail(state, { type: 'playSpecial', actorId: actor, instanceId }, 'INVALID_TARGET');
        expect(state.choice).toBeNull();
        expect(state.turnPlayerId).toBe(actor);
        expect(state.hands[actor]).toContain(instanceId);
      }
    }
  });

  it('rejects Note before anyone has submitted instead of opening an empty chooser', () => {
    const state = startGame(3, 8);
    const actor = actorOf(state);
    const note = give(state, actor, 'note');
    give(state, actor, 'comment');
    expect(Object.keys(state.submissions)).toEqual([]);
    expect(toPrivateView(state, actor).playableSpecialIds).not.toContain(note);
    fail(state, { type: 'playSpecial', actorId: actor, instanceId: note }, 'INVALID_TARGET');
  });

  it('treats disconnected opponents as unavailable targets', () => {
    const state = startGame(3, 9);
    const actor = actorOf(state);
    const block = give(state, actor, 'block');
    give(state, actor, 'comment');
    const onlyMe = new Set([actor]);
    expect(toPrivateView(state, actor).playableSpecialIds).toContain(block);
    expect(toPrivateView(state, actor, onlyMe).playableSpecialIds).not.toContain(block);
    const before = cloneState(state);
    const result = reduce(
      state,
      { type: 'playSpecial', actorId: actor, instanceId: block },
      { now: 1, connectedIds: onlyMe },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_TARGET');
    expect(state).toEqual(before);
  });

  it('still opens the chooser when one target is legal', () => {
    let state = startGame(3, 10);
    const actor = actorOf(state);
    const [protectedId, openId] = othersOf(state, actor);
    if (protectedId === undefined || openId === undefined) throw new Error('setup');
    state.verified.push(protectedId);
    const block = give(state, actor, 'block');
    give(state, actor, 'comment');
    expect(toPrivateView(state, actor).playableSpecialIds).toContain(block);
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: block });
    expect(state.choice?.kind).toBe('target');
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: openId });
    expect(state.blocks).toContain(openId);
  });

  it('keeps a drawn targeted special in hand when nobody can be targeted', () => {
    const state = startGame(3, 11);
    const actor = actorOf(state);
    for (const id of othersOf(state, actor)) state.verified.push(id);
    const attack = give(state, actor, 'attack_two');
    give(state, actor, 'comment');
    state.drawnCardId = attack;
    state.drawDecision = { playerId: actor, instanceId: attack, startedAt: 0 };
    expect(toPrivateView(state, actor).playableSpecialIds).toEqual([]);
    fail(state, { type: 'playDrawn', actorId: actor }, 'INVALID_TARGET');
    expect(state.drawDecision.instanceId).toBe(attack);
  });
});
