import { describe, expect, it } from 'vitest';
import { toPublicView, type GameState } from '../src/index.js';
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
  playToDiscussion,
  startGame,
} from './helpers.js';

/** p1 plays Engelle with one other card left, so p1 is down to one card by own action. */
function downToOne(): GameState {
  const block = give(startGame(3, { catalog: fullCatalog(6) }), 'p1', 'block');
  const keep = commentsOf(block.state, 'p1')[0] ?? '';
  const state = keepOnly(block.state, 'p1', [block.id, keep]);
  return apply(state, { type: 'playSpecial', actorId: 'p1', instanceId: block.id, targetId: 'p3' });
}

describe('Son Yorum!', () => {
  it('T14: a forgotten call can be reported for a +2 penalty', () => {
    const state = downToOne();
    expect(state.lastCalls.p1?.status).toBe('pending');
    expect(toPublicView(state).players.find((p) => p.id === 'p1')?.lastCall).toBe('notCalled');
    const { state: after, events } = applyWithEvents(state, {
      type: 'reportLast',
      actorId: 'p2',
      targetId: 'p1',
    });
    expect(handSize(after, 'p1')).toBe(3);
    expect(after.lastCalls.p1).toBeUndefined();
    expect(events).toContainEqual({
      type: 'lastReported',
      reporterId: 'p2',
      targetId: 'p1',
      correct: true,
    });
  });

  it('T14: after calling, a report costs the reporter +2', () => {
    let state = apply(downToOne(), { type: 'callLast', actorId: 'p1' });
    expect(state.lastCalls.p1?.status).toBe('called');
    const p2 = handSize(state, 'p2');
    state = apply(state, { type: 'reportLast', actorId: 'p2', targetId: 'p1' });
    expect(handSize(state, 'p2')).toBe(p2 + 2);
    expect(handSize(state, 'p1')).toBe(1);
  });

  it('T14: the window closes at the next phase change', () => {
    let state = downToOne();
    state = passAllSpecials(state);
    expect(state.lastCalls.p1?.status).toBe('expired');
    const p3 = handSize(state, 'p3');
    state = apply(state, { type: 'reportLast', actorId: 'p3', targetId: 'p1' });
    expect(handSize(state, 'p3')).toBe(p3 + 2);
    expectRejected(state, { type: 'callLast', actorId: 'p1' }, 'CANNOT_CALL_LAST');
  });

  it('a report against someone with more than one card is false', () => {
    const state = startGame(3, { catalog: fullCatalog(6) });
    const after = apply(state, { type: 'reportLast', actorId: 'p2', targetId: 'p3' });
    expect(handSize(after, 'p2')).toBe(8);
  });

  it('cannot call without exactly one card, nor report oneself', () => {
    const state = startGame(3, { catalog: fullCatalog(6) });
    expectRejected(state, { type: 'callLast', actorId: 'p1' }, 'CANNOT_CALL_LAST');
    expectRejected(state, { type: 'reportLast', actorId: 'p1', targetId: 'p1' }, 'INVALID_TARGET');
  });

  it('winning down to one card opens a window that lasts until the next round starts', () => {
    let state = startGame(3, { catalog: fullCatalog(6) });
    const [a, b] = commentsOf(state, 'p2');
    state = keepOnly(state, 'p2', [a ?? '', b ?? '']);
    state = playToDiscussion(state);
    state = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' });
    expect(state.phase).toBe('ROUND_END');
    expect(state.lastCalls.p2?.status).toBe('pending');
    const caught = apply(state, { type: 'reportLast', actorId: 'p3', targetId: 'p2' });
    expect(handSize(caught, 'p2')).toBe(3);

    const next = apply(state, { type: 'nextRound', actorId: 'p1' });
    expect(next.lastCalls.p2?.status).toBe('expired');
  });

  it('a finished player cannot report and cannot be caught', () => {
    const unfollow = give(startGame(3, { catalog: fullCatalog(6) }), 'p1', 'unfollow');
    const card = commentsOf(unfollow.state, 'p1')[0] ?? '';
    const state = apply(keepOnly(unfollow.state, 'p1', [unfollow.id, card]), {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: unfollow.id,
      targetId: 'p2',
      cardIds: [card],
    });
    expectRejected(
      state,
      { type: 'reportLast', actorId: 'p1', targetId: 'p2' },
      'PLAYER_NOT_ACTIVE',
    );
    const p3 = handSize(state, 'p3');
    expect(
      handSize(apply(state, { type: 'reportLast', actorId: 'p3', targetId: 'p1' }), 'p3'),
    ).toBe(p3 + 2);
  });
});
