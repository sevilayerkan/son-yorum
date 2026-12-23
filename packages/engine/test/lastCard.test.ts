import { describe, expect, it } from 'vitest';
import { createGame, reduce, toPrivateView, type GameState } from '../src/index.js';
import { apply, card, fail, fullCatalog, give, startGame } from './helpers.js';

function actorOf(state: GameState): string {
  if (state.turnPlayerId === null) throw new Error('no turn');
  return state.turnPlayerId;
}

function othersOf(state: GameState, id: string): string[] {
  return state.seatOrder.filter((seat) => seat !== id && state.players[seat]?.status === 'active');
}

function keepOnly(state: GameState, playerId: string, instanceId: string): void {
  const hand = state.hands[playerId] ?? [];
  state.discardPile.push(...hand.filter((id) => id !== instanceId));
  state.hands[playerId] = [instanceId];
}

function solo(seed = 1): GameState {
  const result = createGame(
    {
      players: [1, 2, 3, 4].map((index) => ({
        id: `p${String(index)}`,
        nickname: `Oyuncu ${String(index)}`,
      })),
      ownerId: 'p1',
      humanId: 'p1',
      matchMode: 'single',
      catalog: fullCatalog(),
      seed,
    },
    { now: 0 },
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

const TARGETED = ['attack_two', 'attack_four', 'block', 'shadow', 'note'] as const;

describe('BUG-002: a last special card with no legal target', () => {
  it('finishes a two-player match when the only opponent is protected', () => {
    for (const effect of TARGETED) {
      for (const viaRetweet of [false, true]) {
        let state = startGame(2, 4);
        const actor = actorOf(state);
        const [opponent] = othersOf(state, actor);
        if (opponent === undefined) throw new Error('no opponent');
        state.verified.push(opponent);
        if (viaRetweet) state.retweetMemory = effect;
        const instanceId = give(state, actor, viaRetweet ? 'retweet' : effect);
        keepOnly(state, actor, instanceId);
        const opponentHand = [...(state.hands[opponent] ?? [])];
        expect(toPrivateView(state, actor).playableSpecialIds).toContain(instanceId);

        state = apply(state, { type: 'playSpecial', actorId: actor, instanceId });

        expect(state.choice).toBeNull();
        expect(state.pendingAttack).toBeNull();
        expect(state.players[actor]?.status).toBe('finished');
        expect(state.players[actor]?.rank).toBe(1);
        expect(state.hands[actor]).toEqual([]);
        expect(state.phase).toBe('FINISHED');
        expect(state.players[opponent]?.rank).toBe(2);
        expect(state.hands[opponent]).toEqual(opponentHand);
        expect(state.blocks).not.toContain(opponent);
        expect(state.shadowBanned).not.toContain(opponent);
        expect(state.discardPile).toContain(instanceId);
        expect(state.retweetMemory).toBe(viaRetweet ? effect : null);
      }
    }
  });

  it('finishes the player and passes the turn on in a multiplayer game', () => {
    let state = startGame(3, 5);
    const actor = actorOf(state);
    const note = give(state, actor, 'note');
    keepOnly(state, actor, note);
    const before = Object.fromEntries(othersOf(state, actor).map((id) => [id, state.hands[id]]));

    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: note });

    expect(state.choice).toBeNull();
    expect(state.players[actor]?.status).toBe('finished');
    expect(state.players[actor]?.rank).toBe(1);
    expect(state.rankings).toEqual([actor]);
    expect(state.phase).toBe('TURN');
    expect(state.turnPlayerId).not.toBe(actor);
    expect(state.turnPlayerId).not.toBeNull();
    for (const [id, hand] of Object.entries(before)) expect(state.hands[id]).toEqual(hand);
    expect(state.sonYorum[actor]).toBeUndefined();
    expect(state.players[actor]?.placement).toBe('finish');

    // A finished player is never dealt back in or given a turn.
    for (let step = 0; step < 6 && state.phase === 'TURN'; step++) {
      const next = actorOf(state);
      expect(next).not.toBe(actor);
      state = apply(state, { type: 'drawCard', actorId: next });
      state = apply(state, { type: 'keepDrawn', actorId: next });
      expect(state.hands[actor]).toEqual([]);
    }
  });

  it('skips only the impossible targets and still applies the effect when one is legal', () => {
    let state = startGame(3, 6);
    const actor = actorOf(state);
    const [protectedId, openId] = othersOf(state, actor);
    if (protectedId === undefined || openId === undefined) throw new Error('setup');
    state.verified.push(protectedId);
    const block = give(state, actor, 'block');
    keepOnly(state, actor, block);
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: block });
    expect(state.choice?.kind).toBe('target');
    fail(
      state,
      { type: 'confirmChoice', actorId: actor, targetId: protectedId },
      'TARGET_PROTECTED',
    );
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: openId });
    expect(state.players[actor]?.status).toBe('finished');
    // Engelle lands on the open player, whose next turn is skipped at once.
    expect(state.retweetMemory).toBe('block');
    expect(state.turnPlayerId).toBe(protectedId);
    expect(state.blocks).toEqual([]);
  });

  it('keeps the target requirement for a card that is not the last one', () => {
    const state = startGame(2, 7);
    const actor = actorOf(state);
    const [opponent] = othersOf(state, actor);
    if (opponent === undefined) throw new Error('no opponent');
    state.verified.push(opponent);
    const block = give(state, actor, 'block');
    // BUG-007: rejected instead of opening an empty chooser; card and turn stay put.
    fail(state, { type: 'playSpecial', actorId: actor, instanceId: block }, 'INVALID_TARGET');
    expect(state.choice).toBeNull();
    expect(state.players[actor]?.status).toBe('active');
    expect(state.hands[actor]).toContain(block);
    expect(state.phase).toBe('TURN');
    expect(state.turnPlayerId).toBe(actor);
  });

  it('rejects the play off turn and still requires Flood and pin comments', () => {
    const state = startGame(3, 8);
    const actor = actorOf(state);
    const [other] = othersOf(state, actor);
    if (other === undefined) throw new Error('setup');
    const note = give(state, other, 'note');
    keepOnly(state, other, note);
    fail(state, { type: 'playSpecial', actorId: other, instanceId: note }, 'NOT_YOUR_TURN');

    for (const effect of ['flood', 'pin'] as const) {
      const lone = startGame(2, 9);
      const player = actorOf(lone);
      const instanceId = give(lone, player, effect);
      keepOnly(lone, player, instanceId);
      fail(lone, { type: 'playSpecial', actorId: player, instanceId }, 'NOT_ENOUGH_CARDS');
    }
  });

  it('lets a reaction chain continue after a last-card attacker finishes', () => {
    let state = startGame(3, 8);
    const actor = actorOf(state);
    const [first, second] = othersOf(state, actor);
    if (first === undefined || second === undefined) throw new Error('setup');
    const attack = give(state, actor, 'attack_two');
    keepOnly(state, actor, attack);
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: attack });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: first });
    expect(state.players[actor]?.status).toBe('finished');
    expect(state.pendingAttack?.targetId).toBe(first);

    const stack = give(state, first, 'attack_two');
    fail(
      state,
      {
        type: 'respondAttack',
        actorId: first,
        action: 'redirect',
        instanceId: stack,
        targetId: actor,
      },
      'INVALID_TARGET',
    );
    keepOnly(state, first, stack);
    const secondSize = state.hands[second]?.length ?? 0;
    state = apply(state, {
      type: 'respondAttack',
      actorId: first,
      action: 'redirect',
      instanceId: stack,
      targetId: second,
    });
    expect(state.players[first]?.status).toBe('finished');
    expect(state.phase).toBe('FINISHED');
    expect(state.rankings).toEqual([actor, first, second]);
    expect(state.hands[second]).toHaveLength(secondSize);
    expect(state.pendingAttack).toBeNull();
  });

  it('ends a single-player match when the human’s last card has no legal target', () => {
    let state = solo(3);
    state.turnPlayerId = 'p1';
    state.verified.push('p2', 'p3', 'p4');
    const attack = give(state, 'p1', 'attack_four');
    keepOnly(state, 'p1', attack);
    state = apply(state, { type: 'playSpecial', actorId: 'p1', instanceId: attack });
    expect(state.phase).toBe('FINISHED');
    expect(state.players.p1?.rank).toBe(1);
    expect(state.players.p1?.placement).toBe('finish');
    for (const bot of ['p2', 'p3', 'p4']) {
      expect(state.players[bot]?.placement).toBe('cards');
      expect(state.hands[bot]).toHaveLength(6);
    }
    expect(state.pendingAttack).toBeNull();
  });
});

describe('Retweet memory after a skipped last-card transfer', () => {
  it('keeps the previous memory when DM kutusu, Takipten çık or Hesap çalındı is skipped', () => {
    for (const effect of ['dm', 'unfollow', 'hacked'] as const) {
      for (const prior of [null, 'block'] as const) {
        for (const viaRetweet of [false, true]) {
          if (viaRetweet && prior !== null) continue;
          let state = startGame(3, 12);
          const actor = actorOf(state);
          const [target] = othersOf(state, actor);
          if (target === undefined) throw new Error('setup');
          state.retweetMemory = viaRetweet ? effect : prior;
          const remembered = state.retweetMemory;
          const instanceId = give(state, actor, viaRetweet ? 'retweet' : effect);
          keepOnly(state, actor, instanceId);
          const targetHand = [...(state.hands[target] ?? [])];
          state = apply(state, { type: 'playSpecial', actorId: actor, instanceId });
          expect(state.players[actor]?.status).toBe('finished');
          expect(state.hands[target]).toEqual(targetHand);
          expect(state.retweetMemory).toBe(remembered);
          expect(state.lastPlayedEffect).toBe(viaRetweet ? 'retweet' : effect);
        }
      }
    }
  });

  it('still records a transfer that resolves', () => {
    let state = startGame(3, 13);
    const actor = actorOf(state);
    const [target] = othersOf(state, actor);
    if (target === undefined) throw new Error('setup');
    const dm = give(state, actor, 'dm');
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: dm });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: target });
    expect(state.retweetMemory).toBe('dm');
  });
});

describe('Edit replacement draw', () => {
  it('refills before completion when Edit discards every other card', () => {
    for (const count of [1, 2]) {
      let state = startGame(3, 14);
      const actor = actorOf(state);
      const edit = give(state, actor, 'edit');
      const others = (state.hands[actor] ?? []).filter((id) => id !== edit).slice(0, count);
      const rest = (state.hands[actor] ?? []).filter((id) => id !== edit && !others.includes(id));
      state.discardPile.push(...rest);
      state.hands[actor] = [edit, ...others];
      state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: edit });
      state = apply(state, { type: 'confirmChoice', actorId: actor, cardIds: others });
      expect(state.players[actor]?.status).toBe('active');
      expect(state.players[actor]?.rank).toBeNull();
      expect(state.rankings).toEqual([]);
      expect(state.hands[actor]).toHaveLength(count);
      for (const id of others) expect(state.hands[actor]).not.toContain(id);
      expect(state.retweetMemory).toBe('edit');
    }
  });

  it('refills on a timed-out random Edit in a two-player game', () => {
    let discarded = 0;
    for (let seed = 15; seed < 45; seed++) {
      let state = startGame(2, seed);
      const actor = actorOf(state);
      const edit = give(state, actor, 'edit');
      const other = (state.hands[actor] ?? []).find((id) => id !== edit);
      if (other === undefined) throw new Error('setup');
      const rest = (state.hands[actor] ?? []).filter((id) => id !== edit && id !== other);
      state.discardPile.push(...rest);
      state.hands[actor] = [edit, other];
      state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: edit });
      state = apply(state, { type: 'autoAct', actorId: actor, kind: 'choice' });
      expect(state.players[actor]?.status).toBe('active');
      expect(state.phase).toBe('TURN');
      expect(state.hands[actor]).toHaveLength(1);
      if (!(state.hands[actor] ?? []).includes(other)) discarded += 1;
    }
    expect(discarded).toBeGreaterThan(0);
  });

  it('still finishes without a refill when Edit is the last card', () => {
    let state = startGame(2, 16);
    const actor = actorOf(state);
    const edit = give(state, actor, 'edit');
    keepOnly(state, actor, edit);
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: edit });
    state = apply(state, { type: 'confirmChoice', actorId: actor, cardIds: [] });
    expect(state.players[actor]?.status).toBe('finished');
    expect(state.hands[actor]).toEqual([]);
    expect(state.phase).toBe('FINISHED');
  });
});

describe('BUG-010: Linç Savar as the last card outside an attack', () => {
  it('finishes the player without a defense effect in a multiplayer game', () => {
    const state = startGame(3, 7);
    const actor = actorOf(state);
    const shield = give(state, actor, 'shield');
    keepOnly(state, actor, shield);
    state.retweetMemory = 'reverse';
    const before = Object.fromEntries(othersOf(state, actor).map((id) => [id, state.hands[id]]));
    expect(toPrivateView(state, actor).playableSpecialIds).toEqual([shield]);

    const result = reduce(
      state,
      { type: 'playSpecial', actorId: actor, instanceId: shield },
      {
        now: 1,
      },
    );
    if (!result.ok) throw new Error(result.error.code);
    const next = apply(state, { type: 'playSpecial', actorId: actor, instanceId: shield });

    expect(next).toEqual(result.state);
    expect(result.events).toContainEqual({
      type: 'specialPlayed',
      playerId: actor,
      effectId: 'shield',
      viaRetweet: false,
      targetId: null,
    });
    expect(result.events.some((event) => event.type === 'attackShielded')).toBe(false);
    expect(next.pendingAttack).toBeNull();
    expect(next.players[actor]?.status).toBe('finished');
    expect(next.players[actor]?.rank).toBe(1);
    expect(next.rankings).toEqual([actor]);
    expect(next.hands[actor]).toEqual([]);
    expect(next.discardPile).toContain(shield);
    expect(next.retweetMemory).toBe('reverse');
    expect(next.phase).toBe('TURN');
    expect(next.turnPlayerId).not.toBe(actor);
    for (const [id, hand] of Object.entries(before)) expect(next.hands[id]).toEqual(hand);

    // A replay of the same play is rejected and changes nothing.
    fail(next, { type: 'playSpecial', actorId: actor, instanceId: shield }, 'NOT_YOUR_TURN');
  });

  it('ends a two-player match and finishes a single-player human', () => {
    const duel = startGame(2, 8);
    const duelist = actorOf(duel);
    const duelShield = give(duel, duelist, 'shield');
    keepOnly(duel, duelist, duelShield);
    const duelNext = apply(duel, { type: 'playSpecial', actorId: duelist, instanceId: duelShield });
    expect(duelNext.phase).toBe('FINISHED');
    expect(duelNext.players[duelist]?.rank).toBe(1);

    const state = solo(9);
    state.turnPlayerId = 'p1';
    const shield = give(state, 'p1', 'shield');
    keepOnly(state, 'p1', shield);
    expect(toPrivateView(state, 'p1').playableSpecialIds).toEqual([shield]);
    const next = apply(state, { type: 'playSpecial', actorId: 'p1', instanceId: shield });
    expect(next.players.p1?.status).toBe('finished');
    expect(next.hands.p1).toEqual([]);
  });

  it('stays reaction-only while other cards remain', () => {
    const state = startGame(3, 10);
    const actor = actorOf(state);
    const shield = give(state, actor, 'shield');
    expect((state.hands[actor] ?? []).length).toBeGreaterThan(1);
    expect(toPrivateView(state, actor).playableSpecialIds).not.toContain(shield);
    fail(state, { type: 'playSpecial', actorId: actor, instanceId: shield }, 'CARD_NOT_PLAYABLE');
  });

  it('does not offer a freshly drawn Linç Savar', () => {
    let state = startGame(3, 11);
    const actor = actorOf(state);
    const comment = card(state, actor, 'comment');
    keepOnly(state, actor, comment);
    const index = state.drawPile.findIndex((id) => state.cards[id]?.effectId === 'shield');
    const [shield] = state.drawPile.splice(index, 1);
    if (shield === undefined) throw new Error('no shield');
    state.drawPile.push(shield);

    state = apply(state, { type: 'drawCard', actorId: actor });

    expect(state.drawDecision?.instanceId).toBe(shield);
    expect(toPrivateView(state, actor).playableSpecialIds).toEqual([]);
    fail(state, { type: 'playDrawn', actorId: actor }, 'CARD_NOT_PLAYABLE');
  });

  it('still cancels an active attack as the last card and keeps Retweet memory', () => {
    let state = startGame(3, 12);
    const attacker = actorOf(state);
    const [target] = othersOf(state, attacker);
    if (target === undefined) throw new Error('no target');
    state.retweetMemory = 'reverse';
    const attack = give(state, attacker, 'attack_two');
    const shield = give(state, target, 'shield');
    keepOnly(state, target, shield);
    state = apply(state, { type: 'playSpecial', actorId: attacker, instanceId: attack });
    state = apply(state, { type: 'confirmChoice', actorId: attacker, targetId: target });
    expect(state.pendingAttack?.targetId).toBe(target);
    expect(toPrivateView(state, target).playableSpecialIds).toEqual([shield]);

    const result = reduce(
      state,
      { type: 'respondAttack', actorId: target, action: 'shield', instanceId: shield },
      { now: 1 },
    );
    if (!result.ok) throw new Error(result.error.code);

    expect(result.events).toContainEqual({ type: 'attackShielded', playerId: target });
    expect(result.state.pendingAttack).toBeNull();
    expect(result.state.discardPile).toEqual(expect.arrayContaining([attack, shield]));
    expect(result.state.players[target]?.status).toBe('finished');
    expect(result.state.retweetMemory).toBe('reverse');
  });
});

describe('BUG-010: a shadow-banned last-card Linç Savar', () => {
  it('finishes the player without a defense effect', () => {
    const state = startGame(3, 13);
    const actor = actorOf(state);
    const shield = give(state, actor, 'shield');
    keepOnly(state, actor, shield);
    state.shadowBanned.push(actor);
    state.retweetMemory = 'reverse';
    expect(toPrivateView(state, actor).playableSpecialIds).toEqual([shield]);

    const result = reduce(
      state,
      { type: 'playSpecial', actorId: actor, instanceId: shield },
      {
        now: 1,
      },
    );
    if (!result.ok) throw new Error(result.error.code);
    const next = apply(state, { type: 'playSpecial', actorId: actor, instanceId: shield });

    expect(next).toEqual(result.state);
    expect(result.events.some((event) => event.type === 'attackShielded')).toBe(false);
    expect(next.players[actor]?.status).toBe('finished');
    expect(next.hands[actor]).toEqual([]);
    expect(next.discardPile).toContain(shield);
    expect(next.retweetMemory).toBe('reverse');
    fail(next, { type: 'playSpecial', actorId: actor, instanceId: shield }, 'NOT_YOUR_TURN');
  });

  it('keeps every other shadow-ban restriction', () => {
    const several = startGame(3, 14);
    const actor = actorOf(several);
    const shield = give(several, actor, 'shield');
    several.shadowBanned.push(actor);
    expect(toPrivateView(several, actor).playableSpecialIds).toEqual([]);
    fail(several, { type: 'playSpecial', actorId: actor, instanceId: shield }, 'CARD_NOT_PLAYABLE');

    const other = startGame(3, 15);
    const player = actorOf(other);
    const reverse = give(other, player, 'reverse');
    keepOnly(other, player, reverse);
    other.shadowBanned.push(player);
    expect(toPrivateView(other, player).playableSpecialIds).toEqual([]);
    fail(other, { type: 'playSpecial', actorId: player, instanceId: reverse }, 'SHADOW_BANNED');
  });
});
