import { describe, expect, it } from 'vitest';
import { createGame, toPrivateView, type GameState } from '../src/index.js';
import { apply, fail, fullCatalog, give, startGame } from './helpers.js';

/** Seats starting at the player whose turn it is, in seat order. */
function seats(state: GameState): string[] {
  const actor = state.turnPlayerId;
  if (actor === null) throw new Error('no turn');
  const start = state.seatOrder.indexOf(actor);
  return state.seatOrder.map((_, i) => state.seatOrder[(start + i) % state.seatOrder.length] ?? '');
}

function keepOnly(state: GameState, playerId: string, instanceId: string): void {
  const hand = state.hands[playerId] ?? [];
  state.discardPile.push(...hand.filter((id) => id !== instanceId));
  state.hands[playerId] = [instanceId];
}

function attack(
  state: GameState,
  actor: string,
  target: string,
  effect: 'attack_two' | 'attack_four' = 'attack_two',
): GameState {
  const instanceId = give(state, actor, effect);
  const played = apply(state, { type: 'playSpecial', actorId: actor, instanceId });
  return apply(played, { type: 'confirmChoice', actorId: actor, targetId: target });
}

function verify(state: GameState, actor: string, instanceId?: string): GameState {
  const card = instanceId ?? give(state, actor, 'verified');
  return apply(state, {
    type: 'respondAttack',
    actorId: actor,
    action: 'verify',
    instanceId: card,
  });
}

describe('Mavi tik as an attack reaction', () => {
  it('passes a +8 chain unchanged to the next eligible seat and keeps the protection', () => {
    let state = startGame(5, 21);
    const [a, b, c, d, e] = seats(state);
    if (!a || !b || !c || !d || !e) throw new Error('setup');
    state = attack(state, a, b, 'attack_four');
    for (const [from, to] of [
      [b, c],
      [c, d],
    ] as const) {
      const stack = give(state, from, 'attack_two');
      state = apply(state, {
        type: 'respondAttack',
        actorId: from,
        action: 'redirect',
        instanceId: stack,
        targetId: to,
      });
    }
    expect(state.pendingAttack?.total).toBe(8);
    const dSize = (state.hands[d]?.length ?? 0) + 1;
    const eSize = state.hands[e]?.length ?? 0;
    const card = give(state, d, 'verified');
    expect(toPrivateView(state, d).playableSpecialIds).toContain(card);
    state = verify(state, d, card);

    expect(state.pendingAttack).toMatchObject({
      targetId: e,
      total: 8,
      latestAttack: 'attack_two',
      initiatorId: a,
      resumeAfterId: a,
    });
    expect(state.verified).toContain(d);
    expect(state.hands[d]).toHaveLength(dSize - 1);
    expect(state.discardPile).toContain(card);
    expect(state.retweetMemory).toBeNull();

    state = apply(state, { type: 'respondAttack', actorId: e, action: 'accept' });
    expect(state.hands[e]).toHaveLength(eSize + 8);
    expect(state.hands[d]).toHaveLength(dSize - 1);
    expect(state.retweetMemory).toBe('attack_two');
    expect(state.turnPlayerId).toBe(b);

    // Protection lasts for the rest of this tweet.
    const block = give(state, b, 'block');
    state = apply(state, { type: 'playSpecial', actorId: b, instanceId: block });
    fail(state, { type: 'confirmChoice', actorId: b, targetId: d }, 'TARGET_PROTECTED');
  });

  it('skips protected and finished seats and may land on the initiator', () => {
    let state = startGame(5, 22);
    const [a, b, c, d, e] = seats(state);
    if (!a || !b || !c || !d || !e) throw new Error('setup');
    state.verified.push(d);
    const finished = state.players[e];
    if (finished === undefined) throw new Error('setup');
    state.discardPile.push(...(state.hands[e] ?? []));
    state.hands[e] = [];
    finished.status = 'finished';
    finished.rank = 1;
    finished.placement = 'finish';
    state.rankings.push(e);
    state = attack(state, a, c);
    state = verify(state, c);
    expect(state.pendingAttack?.targetId).toBe(a);
    expect(state.pendingAttack?.total).toBe(2);
  });

  it('follows the current direction after U dönüşü', () => {
    let state = startGame(4, 23);
    const [a, b, c, d] = seats(state);
    if (!a || !b || !c || !d) throw new Error('setup');
    state.direction = -1;
    state = attack(state, a, c);
    state = verify(state, c);
    expect(state.pendingAttack?.targetId).toBe(b);
  });

  it('bounces once in a two-player game and cancels when nobody is left', () => {
    let state = startGame(2, 24);
    const [a, b] = seats(state);
    if (!a || !b) throw new Error('setup');
    state = attack(state, a, b, 'attack_four');
    state = verify(state, b);
    expect(state.pendingAttack).toMatchObject({ targetId: a, total: 4 });
    const sizes = { a: state.hands[a]?.length ?? 0, b: state.hands[b]?.length ?? 0 };
    const chainCards = [...(state.pendingAttack?.cardIds ?? [])];
    const card = give(state, a, 'verified');
    state = verify(state, a, card);
    expect(state.pendingAttack).toBeNull();
    expect(state.hands[a]).toHaveLength(sizes.a);
    expect(state.hands[b]).toHaveLength(sizes.b);
    for (const id of [...chainCards, card]) expect(state.discardPile).toContain(id);
    expect(state.retweetMemory).toBeNull();
    expect(state.verified).toEqual(expect.arrayContaining([a, b]));
    expect(state.phase).toBe('TURN');
    expect(state.turnPlayerId).toBe(b);
  });

  it('cancels the chain without a penalty when no other seat is eligible', () => {
    let state = startGame(4, 25);
    const [a, b, c, d] = seats(state);
    if (!a || !b || !c || !d) throw new Error('setup');
    state = attack(state, a, b);
    state.verified.push(a, c, d);
    const before = Object.fromEntries(state.seatOrder.map((id) => [id, state.hands[id]?.length]));
    state = verify(state, b);
    expect(state.pendingAttack).toBeNull();
    for (const id of [a, c, d]) expect(state.hands[id]?.length).toBe(before[id]);
    expect(state.turnPlayerId).toBe(b);
  });

  it('leaves Linç Savar able to cancel the redirected chain', () => {
    let state = startGame(3, 26);
    const [a, b, c] = seats(state);
    if (!a || !b || !c) throw new Error('setup');
    state = attack(state, a, b);
    state = verify(state, b);
    expect(state.pendingAttack?.targetId).toBe(c);
    const cSize = (state.hands[c]?.length ?? 0) + 1;
    const shield = give(state, c, 'shield');
    state = apply(state, {
      type: 'respondAttack',
      actorId: c,
      action: 'shield',
      instanceId: shield,
    });
    expect(state.pendingAttack).toBeNull();
    expect(state.hands[c]).toHaveLength(cSize - 1);
    expect(state.retweetMemory).toBeNull();
    expect(state.turnPlayerId).toBe(b);
  });

  it('works while shadow-banned and as the last card', () => {
    let state = startGame(3, 27);
    const [a, b, c] = seats(state);
    if (!a || !b || !c) throw new Error('setup');
    state = attack(state, a, b);
    state.shadowBanned.push(b);
    const card = give(state, b, 'verified');
    keepOnly(state, b, card);
    state = verify(state, b, card);
    expect(state.players[b]?.status).toBe('finished');
    expect(state.players[b]?.rank).toBe(1);
    expect(state.pendingAttack).toMatchObject({ targetId: c, total: 2 });

    let duo = startGame(2, 28);
    const [x, y] = seats(duo);
    if (!x || !y) throw new Error('setup');
    duo = attack(duo, x, y);
    const last = give(duo, y, 'verified');
    keepOnly(duo, y, last);
    const xSize = duo.hands[x]?.length ?? 0;
    duo = verify(duo, y, last);
    expect(duo.phase).toBe('FINISHED');
    expect(duo.rankings).toEqual([y, x]);
    expect(duo.hands[x]).toHaveLength(xSize);
    expect(duo.pendingAttack).toBeNull();
  });

  it('ends a single-player match when the human reacts with the last card', () => {
    const created = createGame(
      {
        players: [1, 2, 3].map((i) => ({ id: `p${String(i)}`, nickname: `Oyuncu ${String(i)}` })),
        ownerId: 'p1',
        humanId: 'p1',
        matchMode: 'single',
        catalog: fullCatalog(),
        seed: 29,
      },
      { now: 0 },
    );
    if (!created.ok) throw new Error(created.error.code);
    let state = created.state;
    state.turnPlayerId = 'p2';
    state = attack(state, 'p2', 'p1');
    const card = give(state, 'p1', 'verified');
    keepOnly(state, 'p1', card);
    state = verify(state, 'p1', card);
    expect(state.phase).toBe('FINISHED');
    expect(state.players.p1?.rank).toBe(1);
    expect(state.pendingAttack).toBeNull();
  });

  it('rejects a wrong player, card or phase without changing state', () => {
    let state = startGame(3, 30);
    const [a, b, c] = seats(state);
    if (!a || !b || !c) throw new Error('setup');
    const early = give(state, b, 'verified');
    fail(
      state,
      { type: 'respondAttack', actorId: b, action: 'verify', instanceId: early },
      'NO_PENDING_ATTACK',
    );
    state = attack(state, a, b);
    const other = give(state, c, 'verified');
    expect(toPrivateView(state, c).playableSpecialIds).not.toContain(other);
    fail(
      state,
      { type: 'respondAttack', actorId: c, action: 'verify', instanceId: other },
      'NOT_ATTACK_TARGET',
    );
    const comment = state.hands[b]?.find((id) => state.cards[id]?.kind === 'comment');
    if (comment === undefined) throw new Error('setup');
    fail(
      state,
      { type: 'respondAttack', actorId: b, action: 'verify', instanceId: comment },
      'CARD_NOT_PLAYABLE',
    );
    state.retweetMemory = 'verified';
    const retweet = give(state, b, 'retweet');
    fail(
      state,
      { type: 'respondAttack', actorId: b, action: 'verify', instanceId: retweet },
      'CARD_NOT_PLAYABLE',
    );
    fail(state, { type: 'respondAttack', actorId: b, action: 'verify' }, 'CARD_NOT_IN_HAND');
  });
});

describe('lone last-card Edit', () => {
  it('keeps the previous Retweet memory when nothing is replaced', () => {
    for (const prior of [null, 'block'] as const) {
      let state = startGame(3, 31);
      const [a] = seats(state);
      if (!a) throw new Error('setup');
      state.retweetMemory = prior;
      const edit = give(state, a, 'edit');
      keepOnly(state, a, edit);
      state = apply(state, { type: 'playSpecial', actorId: a, instanceId: edit });
      state = apply(state, { type: 'confirmChoice', actorId: a, cardIds: [] });
      expect(state.players[a]?.status).toBe('finished');
      expect(state.retweetMemory).toBe(prior);
    }
  });
});
