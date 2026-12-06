import { describe, expect, it } from 'vitest';
import { cloneState, toPublicView, type GameState } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  commentsOf,
  expectRejected,
  fullCatalog,
  give,
  handSize,
  keepOnly,
  passAllSpecials,
  skipToNextRound,
  startGame,
  withStatus,
} from './helpers.js';

function setup(players = 3): GameState {
  return startGame(players, { catalog: fullCatalog(6) });
}

function playOn(state: GameState, actorId: string, instanceId: string, targetId?: string) {
  return apply(state, {
    type: 'playSpecial',
    actorId,
    instanceId,
    ...(targetId === undefined ? {} : { targetId }),
  });
}

describe('Engelle (block)', () => {
  it('skips the target’s special turn, selection and draws in the next round only', () => {
    const { state: given, id } = give(setup(), 'p1', 'block');
    let state = playOn(given, 'p1', id, 'p2');
    expect(state.statuses).toContainEqual({ type: 'blocked', playerId: 'p2', round: 2 });
    expect(state.turn.currentPlayerId).toBe('p2');

    state = skipToNextRound(state);
    expect(state.round).toBe(2);
    expect(state.turn.currentPlayerId).toBe('p3');
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.turn.currentPlayerId).toBe('p1');
    expectRejected(state, { type: 'passSpecial', actorId: 'p2' }, 'NOT_YOUR_TURN');
    state = passAllSpecials(state);
    expect(Object.keys(state.selections).sort()).toEqual(['p1', 'p3']);
    expectRejected(state, { type: 'drawCard', actorId: 'p2' }, 'PLAYER_NOT_ACTIVE');

    state = skipToNextRound(state);
    expect(state.round).toBe(3);
    state = passAllSpecials(state);
    expect(Object.keys(state.selections).sort()).toEqual(['p1', 'p2', 'p3']);
  });

  it('a blocked player can still be targeted', () => {
    let state = withStatus(setup(), 'blocked', 'p2');
    const lynch = give(state, 'p1', 'attack_two');
    state = playOn(lynch.state, 'p1', lynch.id, 'p2');
    expect(state.pendingAttack?.targetId).toBe('p2');
  });
});

describe('Gölge ban (shadow)', () => {
  it('stops every non-defensive special next round but allows exchange', () => {
    const first = give(setup(), 'p1', 'shadow');
    let state = playOn(first.state, 'p1', first.id, 'p3');
    expect(state.statuses).toContainEqual({ type: 'shadowBanned', playerId: 'p3', round: 2 });

    state = skipToNextRound(state);
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    const block = give(state, 'p3', 'block');
    state = block.state;
    expectRejected(
      state,
      { type: 'playSpecial', actorId: 'p3', instanceId: block.id, targetId: 'p1' },
      'SHADOW_BANNED',
    );
    const exchanged = apply(state, {
      type: 'exchangeSpecial',
      actorId: 'p3',
      instanceId: block.id,
    });
    expect(exchanged.hands.p3).not.toContain(block.id);

    let selecting = passAllSpecials(state);
    const pin = give(selecting, 'p3', 'pin');
    selecting = pin.state;
    expectRejected(
      selecting,
      {
        type: 'selectComment',
        actorId: 'p3',
        instanceIds: [commentsOf(selecting, 'p3')[0] ?? ''],
        pinId: pin.id,
      },
      'SHADOW_BANNED',
    );
  });
});

describe('Mavi tik (verified)', () => {
  it('protects only the player, only next round, from every targeted effect', () => {
    const verified = give(setup(), 'p1', 'verified');
    let state = playOn(verified.state, 'p1', verified.id);
    expect(state.statuses).toContainEqual({ type: 'verified', playerId: 'p1', round: 2 });

    const sameRound = give(state, 'p2', 'block');
    expect(playOn(sameRound.state, 'p2', sameRound.id, 'p1').statuses).toContainEqual({
      type: 'blocked',
      playerId: 'p1',
      round: 2,
    });

    state = skipToNextRound(state);
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    for (const effect of ['attack_two', 'block', 'dm', 'shadow', 'hacked'] as const) {
      const card = give(state, 'p3', effect);
      expectRejected(
        card.state,
        { type: 'playSpecial', actorId: 'p3', instanceId: card.id, targetId: 'p1' },
        'TARGET_PROTECTED',
      );
    }
    const unfollow = give(state, 'p3', 'unfollow');
    expectRejected(
      unfollow.state,
      {
        type: 'playSpecial',
        actorId: 'p3',
        instanceId: unfollow.id,
        targetId: 'p1',
        cardIds: [commentsOf(unfollow.state, 'p3')[0] ?? ''],
      },
      'TARGET_PROTECTED',
    );
  });
});

describe('Edit', () => {
  it('replaces exactly two other cards and keeps them out of the redraw', () => {
    const edit = give(setup(), 'p1', 'edit');
    const [a, b] = commentsOf(edit.state, 'p1');
    const before = handSize(edit.state, 'p1');
    const { state, events } = applyWithEvents(edit.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: edit.id,
      cardIds: [a ?? '', b ?? ''],
    });
    expect(handSize(state, 'p1')).toBe(before - 1);
    expect(state.hands.p1).not.toContain(a);
    expect(state.discardPile).toEqual(expect.arrayContaining([edit.id, a, b]));
    expect(events).toContainEqual({ type: 'cardsEdited', playerId: 'p1', count: 2 });
  });

  it('needs exactly two other cards from the own hand', () => {
    const edit = give(setup(), 'p1', 'edit');
    const [a, b] = commentsOf(edit.state, 'p1');
    const play = { type: 'playSpecial', actorId: 'p1', instanceId: edit.id } as const;
    expectRejected(edit.state, { ...play, cardIds: [a ?? ''] }, 'INVALID_SELECTION');
    expectRejected(edit.state, { ...play, cardIds: [a ?? '', a ?? ''] }, 'INVALID_SELECTION');
    expectRejected(edit.state, { ...play, cardIds: [a ?? '', edit.id] }, 'CARD_NOT_IN_HAND');
    const other = commentsOf(edit.state, 'p2')[0] ?? '';
    expectRejected(edit.state, { ...play, cardIds: [b ?? '', other] }, 'CARD_NOT_IN_HAND');
    const short = keepOnly(edit.state, 'p1', [edit.id, a ?? '']);
    expectRejected(short, { ...play, cardIds: [a ?? '', b ?? ''] }, 'CARD_NOT_IN_HAND');
  });
});

describe('DM kutusu', () => {
  it('swaps one random card each way and keeps hand sizes', () => {
    const dm = give(setup(), 'p1', 'dm');
    const p1Before = (dm.state.hands.p1 ?? []).filter((id) => id !== dm.id);
    const p2Before = [...(dm.state.hands.p2 ?? [])];
    const state = playOn(dm.state, 'p1', dm.id, 'p2');
    const p1After = state.hands.p1 ?? [];
    const p2After = state.hands.p2 ?? [];
    expect(p1After).toHaveLength(p1Before.length);
    expect(p2After).toHaveLength(p2Before.length);
    expect(p1After.filter((id) => !p1Before.includes(id))).toHaveLength(1);
    expect(p2After.filter((id) => !p2Before.includes(id))).toHaveLength(1);
  });

  it('needs at least one other card on both sides', () => {
    const dm = give(setup(), 'p1', 'dm');
    expectRejected(
      keepOnly(dm.state, 'p1', [dm.id]),
      { type: 'playSpecial', actorId: 'p1', instanceId: dm.id, targetId: 'p2' },
      'NOT_ENOUGH_CARDS',
    );
  });
});

describe('Gündem değişti (trend)', () => {
  it('opens a new tweet during special turns only', () => {
    const trend = give(setup(), 'p1', 'trend');
    const old = trend.state.currentTweetId;
    const state = playOn(trend.state, 'p1', trend.id);
    expect(state.currentTweetId).not.toBe(old);
    expect(state.usedTweets).toContain(old);

    let selecting = passAllSpecials(trend.state);
    selecting = apply(selecting, { type: 'passComment', actorId: 'p2' });
    expectRejected(
      selecting,
      { type: 'playSpecial', actorId: 'p1', instanceId: trend.id },
      'INVALID_PHASE',
    );
  });
});

describe('Takipten çık (unfollow)', () => {
  it('gives a chosen card to another player', () => {
    const unfollow = give(setup(), 'p1', 'unfollow');
    const card = commentsOf(unfollow.state, 'p1')[0] ?? '';
    const state = apply(unfollow.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: unfollow.id,
      targetId: 'p2',
      cardIds: [card],
    });
    expect(state.hands.p2).toContain(card);
    expect(handSize(state, 'p1')).toBe(handSize(unfollow.state, 'p1') - 2);
  });

  it('T13: giving away the last card finishes the player at once', () => {
    const unfollow = give(setup(), 'p1', 'unfollow');
    const card = commentsOf(unfollow.state, 'p1')[0] ?? '';
    const state = apply(keepOnly(unfollow.state, 'p1', [unfollow.id, card]), {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: unfollow.id,
      targetId: 'p2',
      cardIds: [card],
    });
    expect(state.players.p1).toMatchObject({ status: 'finished', rank: 1 });
    expect(state.turn.currentPlayerId).toBe('p2');
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'PLAYER_NOT_ACTIVE');
  });
});

describe('Hesap çalındı (hacked)', () => {
  it('swaps whole hands; a target left with one card counts as having called', () => {
    const hacked = give(setup(), 'p1', 'hacked');
    const keep = commentsOf(hacked.state, 'p1')[0] ?? '';
    const state0 = keepOnly(hacked.state, 'p1', [hacked.id, keep]);
    const p2Hand = [...(state0.hands.p2 ?? [])];
    const state = playOn(state0, 'p1', hacked.id, 'p2');
    expect(state.hands.p1).toEqual(p2Hand);
    expect(state.hands.p2).toEqual([keep]);
    expect(state.lastCalls.p2?.status).toBe('called');
    expect(toPublicView(state).players.find((p) => p.id === 'p2')?.lastCall).toBe('called');

    const reported = apply(state, { type: 'reportLast', actorId: 'p3', targetId: 'p2' });
    expect(handSize(reported, 'p3')).toBe(handSize(state, 'p3') + 2);
  });

  it('playing it as the last card hands an empty hand to the target, who finishes', () => {
    const hacked = give(setup(), 'p1', 'hacked');
    const state = playOn(keepOnly(hacked.state, 'p1', [hacked.id]), 'p1', hacked.id, 'p2');
    expect(state.players.p2).toMatchObject({ status: 'finished', rank: 1 });
    expect(state.players.p1?.status).toBe('active');
    expect(state.turn.currentPlayerId).toBe('p3');
  });
});

describe('Retweet', () => {
  it('copies the last effect of this round with a new target', () => {
    const block = give(setup(), 'p1', 'block');
    const retweet = give(block.state, 'p2', 'retweet');
    let state = playOn(retweet.state, 'p1', block.id, 'p3');
    const { state: after, events } = applyWithEvents(state, {
      type: 'playSpecial',
      actorId: 'p2',
      instanceId: retweet.id,
      targetId: 'p1',
    });
    expect(after.statuses).toContainEqual({ type: 'blocked', playerId: 'p1', round: 2 });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'specialPlayed', effectId: 'block', viaRetweet: true }),
    );
    expect(after.lastEffect).toBe('block');
    state = after;
    expect(state.activeCardUsedBy).toContain('p2');
  });

  it('a Retweet after a Retweet copies the copied effect', () => {
    const block = give(setup(4), 'p1', 'block');
    const first = give(block.state, 'p2', 'retweet');
    const second = give(first.state, 'p3', 'retweet');
    let state = playOn(second.state, 'p1', block.id, 'p4');
    state = playOn(state, 'p2', first.id, 'p4');
    state = playOn(state, 'p3', second.id, 'p1');
    expect(state.statuses).toContainEqual({ type: 'blocked', playerId: 'p1', round: 2 });
  });

  it('has nothing to copy at the start of a round', () => {
    const retweet = give(setup(), 'p1', 'retweet');
    expectRejected(
      retweet.state,
      { type: 'playSpecial', actorId: 'p1', instanceId: retweet.id, targetId: 'p2' },
      'NOTHING_TO_COPY',
    );
    const block = give(retweet.state, 'p1', 'block');
    let state = playOn(block.state, 'p1', block.id, 'p2');
    state = skipToNextRound(state);
    expect(state.lastEffect).toBeNull();
  });
});

describe('U dönüşü (reverse)', () => {
  it('reverses direction and gives everyone a new turn and card right', () => {
    const reverse = give(setup(), 'p1', 'reverse');
    const block = give(reverse.state, 'p1', 'block');
    let state = playOn(block.state, 'p1', reverse.id);
    expect(state.direction).toBe(-1);
    expect(state.turn.currentPlayerId).toBe('p3');
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.turn.currentPlayerId).toBe('p2');
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    expect(state.turn.currentPlayerId).toBe('p1');
    state = playOn(state, 'p1', block.id, 'p2');
    expect(state.phase).toBe('COMMENT_SELECTION');
  });

  it('lets players who already acted take another turn', () => {
    let state = setup();
    state = apply(state, { type: 'passSpecial', actorId: 'p1' });
    const reverse = give(state, 'p2', 'reverse');
    state = playOn(reverse.state, 'p2', reverse.id);
    expect(state.turn.currentPlayerId).toBe('p1');
    state = apply(state, { type: 'passSpecial', actorId: 'p1' });
    expect(state.turn.currentPlayerId).toBe('p3');
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.turn.currentPlayerId).toBe('p2');
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    expect(state.phase).toBe('COMMENT_SELECTION');
  });

  it('with two players the one who reversed plays again at once', () => {
    const reverse = give(setup(2), 'p1', 'reverse');
    let state = playOn(reverse.state, 'p1', reverse.id);
    expect(state.turn.currentPlayerId).toBe('p1');
    state = apply(state, { type: 'passSpecial', actorId: 'p1' });
    expect(state.turn.currentPlayerId).toBe('p2');
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    expect(state.phase).toBe('COMMENT_SELECTION');
  });

  it('keeps the direction in later rounds, including the next starter', () => {
    const reverse = give(setup(), 'p1', 'reverse');
    let state = playOn(reverse.state, 'p1', reverse.id);
    state = skipToNextRound(state);
    expect(state.direction).toBe(-1);
    expect(state.roundStarterId).toBe('p3');
    expect(state.turn.currentPlayerId).toBe('p3');
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.turn.currentPlayerId).toBe('p2');
  });
});

describe('active card limit', () => {
  it('T29: one active card per round; Başa sabitle stays free', () => {
    const verified = give(setup(), 'p1', 'verified');
    const flood = give(verified.state, 'p1', 'flood');
    const pin = give(flood.state, 'p1', 'pin');
    let state = playOn(pin.state, 'p1', verified.id);
    state = passAllSpecials(state);
    const [a, b] = commentsOf(state, 'p1');
    expectRejected(
      state,
      {
        type: 'selectComment',
        actorId: 'p1',
        instanceIds: [a ?? '', b ?? ''],
        floodId: flood.id,
      },
      'ACTIVE_LIMIT_REACHED',
    );
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [a ?? ''],
      pinId: pin.id,
    });
    expect(state.selections.p1?.pinId).toBe(pin.id);
  });
});

describe('exchange (takas)', () => {
  it('T08: swaps a special for a random card, keeps the hand size and uses the draw right', () => {
    const block = give(setup(), 'p1', 'block');
    const before = handSize(block.state, 'p1');
    const { state, events } = applyWithEvents(block.state, {
      type: 'exchangeSpecial',
      actorId: 'p1',
      instanceId: block.id,
    });
    expect(handSize(state, 'p1')).toBe(before);
    expect(state.hands.p1).not.toContain(block.id);
    expect(state.discardPile).toContain(block.id);
    expect(events).toContainEqual({ type: 'specialExchanged', playerId: 'p1' });
    expect(state.turn.currentPlayerId).toBe('p1');
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'DRAW_ALREADY_USED');
  });

  it('rejects comments, other turns and cards in the own selection', () => {
    let state = setup();
    const comment = commentsOf(state, 'p1')[0] ?? '';
    expectRejected(
      state,
      { type: 'exchangeSpecial', actorId: 'p1', instanceId: comment },
      'INVALID_CARD',
    );
    const p2Special = give(state, 'p2', 'block');
    expectRejected(
      p2Special.state,
      { type: 'exchangeSpecial', actorId: 'p2', instanceId: p2Special.id },
      'NOT_YOUR_TURN',
    );
    const pin = give(state, 'p1', 'pin');
    state = passAllSpecials(pin.state);
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [commentsOf(state, 'p1')[0] ?? ''],
      pinId: pin.id,
    });
    expectRejected(
      state,
      { type: 'exchangeSpecial', actorId: 'p1', instanceId: pin.id },
      'INVALID_SELECTION',
    );
  });

  it('is rejected when no card can be drawn, without losing the card', () => {
    const block = give(setup(), 'p1', 'block');
    const empty = cloneState(block.state);
    empty.discardPile.push(...empty.drawPile);
    empty.drawPile = [];
    const stripped = cloneState(empty);
    stripped.hands.p3?.push(...stripped.discardPile);
    stripped.discardPile = [];
    expectRejected(
      stripped,
      { type: 'exchangeSpecial', actorId: 'p1', instanceId: block.id },
      'NO_CARDS_AVAILABLE',
    );
  });
});
