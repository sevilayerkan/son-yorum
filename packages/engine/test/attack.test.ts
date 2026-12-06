import { describe, expect, it } from 'vitest';
import { cloneState, type GameState } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  expectRejected,
  fullCatalog,
  give,
  handSize,
  keepOnly,
  startGame,
  withStatus,
} from './helpers.js';

function setup(players = 3): GameState {
  return startGame(players, { catalog: fullCatalog(6) });
}

describe('attack chain', () => {
  it('T09: +2, +4, +2 chain lands 8 on the last target, who may be an earlier player', () => {
    const first = give(setup(), 'p1', 'attack_two');
    const card = first.id;
    let state = first.state;
    const viral = give(state, 'p2', 'attack_four');
    const lynch = give(viral.state, 'p3', 'attack_two');
    state = lynch.state;
    const p1Before = handSize(state, 'p1');

    state = apply(state, { type: 'playSpecial', actorId: 'p1', instanceId: card, targetId: 'p2' });
    expect(state.pendingAttack).toMatchObject({ initiatorId: 'p1', targetId: 'p2', total: 2 });
    state = apply(state, {
      type: 'respondAttack',
      actorId: 'p2',
      action: 'redirect',
      instanceId: viral.id,
      targetId: 'p3',
    });
    expect(state.pendingAttack?.total).toBe(6);
    state = apply(state, {
      type: 'respondAttack',
      actorId: 'p3',
      action: 'redirect',
      instanceId: lynch.id,
      targetId: 'p1',
    });
    expect(state.pendingAttack).toMatchObject({ targetId: 'p1', total: 8 });

    const { state: after, events } = applyWithEvents(state, {
      type: 'respondAttack',
      actorId: 'p1',
      action: 'accept',
    });
    expect(handSize(after, 'p1')).toBe(p1Before - 1 + 8);
    expect(events).toContainEqual({ type: 'attackAccepted', playerId: 'p1', total: 8 });
    expect(after.pendingAttack).toBeNull();
    expect(after.discardPile).toEqual(expect.arrayContaining([card, viral.id, lynch.id]));
    expect(after.turn.currentPlayerId).toBeNull();
  });

  it('T10: Linç Savar cancels the whole chain; a separate attack is still possible', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const shield = give(lynch.state, 'p2', 'shield');
    const counter = give(shield.state, 'p2', 'attack_two');
    state = counter.state;
    const sizes = state.seatOrder.map((id) => handSize(state, id));

    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    const { state: after, events } = applyWithEvents(state, {
      type: 'respondAttack',
      actorId: 'p2',
      action: 'shield',
      instanceId: shield.id,
    });
    expect(events).toContainEqual({ type: 'attackShielded', playerId: 'p2' });
    expect(events.some((e) => e.type === 'cardsDrawn')).toBe(false);
    expect(after.seatOrder.map((id) => handSize(after, id))).toEqual([
      (sizes[0] ?? 0) - 1,
      (sizes[1] ?? 0) - 1,
      sizes[2],
    ]);
    expect(after.turn.currentPlayerId).toBeNull();

    const second = apply(after, {
      type: 'playSpecial',
      actorId: 'p2',
      instanceId: counter.id,
      targetId: 'p1',
    });
    expect(second.pendingAttack).toMatchObject({ initiatorId: 'p2', targetId: 'p1', total: 2 });
  });

  it('rejects self, unknown and protected targets without spending the card', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    state = withStatus(lynch.state, 'verified', 'p3');
    const play = { type: 'playSpecial', actorId: 'p1', instanceId: lynch.id } as const;
    expectRejected(state, { ...play, targetId: 'p1' }, 'INVALID_TARGET');
    expectRejected(state, { ...play, targetId: 'nobody' }, 'INVALID_TARGET');
    expectRejected(state, { ...play }, 'INVALID_TARGET');
    expectRejected(state, { ...play, targetId: 'p3' }, 'TARGET_PROTECTED');
  });

  it('cannot redirect to a protected player or to oneself', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const counter = give(lynch.state, 'p2', 'attack_two');
    state = withStatus(counter.state, 'verified', 'p3');
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    const redirect = {
      type: 'respondAttack',
      actorId: 'p2',
      action: 'redirect',
      instanceId: counter.id,
    } as const;
    expectRejected(state, { ...redirect, targetId: 'p3' }, 'TARGET_PROTECTED');
    expectRejected(state, { ...redirect, targetId: 'p2' }, 'INVALID_TARGET');
  });

  it('only the current target may answer and the turn waits for the chain', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    state = apply(lynch.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    expectRejected(
      state,
      { type: 'respondAttack', actorId: 'p3', action: 'accept' },
      'NOT_ATTACK_TARGET',
    );
    expectRejected(state, { type: 'passSpecial', actorId: 'p1' }, 'ATTACK_PENDING');
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'ATTACK_PENDING');
    expectRejected(
      state,
      { type: 'respondAttack', actorId: 'p2', action: 'shield', instanceId: lynch.id },
      'CARD_NOT_IN_HAND',
    );
  });

  it('rejects an unknown attack response action', () => {
    const lynch = give(setup(), 'p1', 'attack_two');
    const counter = give(lynch.state, 'p2', 'attack_two');
    const state = apply(counter.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    expectRejected(
      state,
      {
        type: 'respondAttack',
        actorId: 'p2',
        action: 'surrender' as 'accept',
        instanceId: counter.id,
        targetId: 'p3',
      },
      'UNKNOWN_COMMAND',
    );
  });

  it('rejects an attack response when there is no attack', () => {
    expectRejected(
      setup(),
      { type: 'respondAttack', actorId: 'p1', action: 'accept' },
      'NO_PENDING_ATTACK',
    );
  });

  it('a player who attacks with the last card finishes at once and cannot be targeted', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const counter = give(lynch.state, 'p2', 'attack_two');
    state = keepOnly(counter.state, 'p1', [lynch.id]);
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    expect(state.players.p1).toMatchObject({ status: 'finished', rank: 1 });
    expectRejected(
      state,
      {
        type: 'respondAttack',
        actorId: 'p2',
        action: 'redirect',
        instanceId: counter.id,
        targetId: 'p1',
      },
      'INVALID_TARGET',
    );
    state = apply(state, { type: 'respondAttack', actorId: 'p2', action: 'accept' });
    expect(state.turn.currentPlayerId).toBeNull();
  });

  it('ends a two-player game when the attacker finishes, discarding the chain', () => {
    let state = setup(2);
    const lynch = give(state, 'p1', 'attack_two');
    state = keepOnly(lynch.state, 'p1', [lynch.id]);
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    expect(state.phase).toBe('FINISHED');
    expect(state.rankings).toEqual(['p1', 'p2']);
    expect(state.pendingAttack).toBeNull();
  });

  it('shadow banned and blocked players may still defend', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const shield = give(lynch.state, 'p2', 'shield');
    state = withStatus(withStatus(shield.state, 'shadowBanned', 'p2'), 'blocked', 'p2');
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    state = apply(state, {
      type: 'respondAttack',
      actorId: 'p2',
      action: 'shield',
      instanceId: shield.id,
    });
    expect(state.pendingAttack).toBeNull();
  });

  it('chain responses do not use up the active card of the responder', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const counter = give(lynch.state, 'p2', 'attack_two');
    const block = give(counter.state, 'p2', 'block');
    state = apply(block.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    state = apply(state, {
      type: 'respondAttack',
      actorId: 'p2',
      action: 'redirect',
      instanceId: counter.id,
      targetId: 'p3',
    });
    state = apply(state, { type: 'respondAttack', actorId: 'p3', action: 'accept' });
    expect(state.turn.currentPlayerId).toBeNull();
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p2',
      instanceId: block.id,
      targetId: 'p3',
    });
    expect(state.activeCardUsedBy).toContain('p2');
  });

  it('Retweet may copy Linç as a new attack but not Viral oldu or Linç Savar', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const retweet = give(lynch.state, 'p2', 'retweet');
    state = apply(retweet.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    state = apply(state, { type: 'respondAttack', actorId: 'p2', action: 'accept' });
    const copied = apply(state, {
      type: 'playSpecial',
      actorId: 'p2',
      instanceId: retweet.id,
      targetId: 'p3',
    });
    expect(copied.pendingAttack).toMatchObject({ initiatorId: 'p2', targetId: 'p3', total: 2 });

    const viral = cloneState(state);
    viral.lastEffect = 'attack_four';
    expectRejected(
      viral,
      { type: 'playSpecial', actorId: 'p2', instanceId: retweet.id, targetId: 'p3' },
      'NOTHING_TO_COPY',
    );
    const shielded = cloneState(state);
    shielded.lastEffect = 'shield';
    expectRejected(
      shielded,
      { type: 'playSpecial', actorId: 'p2', instanceId: retweet.id, targetId: 'p3' },
      'NOTHING_TO_COPY',
    );
  });

  it('Retweet is not a valid chain response', () => {
    let state = setup();
    const lynch = give(state, 'p1', 'attack_two');
    const retweet = give(lynch.state, 'p2', 'retweet');
    state = apply(retweet.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    expectRejected(
      state,
      {
        type: 'respondAttack',
        actorId: 'p2',
        action: 'redirect',
        instanceId: retweet.id,
        targetId: 'p3',
      },
      'INVALID_CARD',
    );
  });

  it('Linç Savar cannot be played on one’s own turn', () => {
    const { state, id } = give(setup(), 'p1', 'shield');
    expectRejected(
      state,
      { type: 'playSpecial', actorId: 'p1', instanceId: id },
      'CARD_NOT_PLAYABLE',
    );
  });
});
