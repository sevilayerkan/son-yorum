import { describe, expect, it } from 'vitest';
import {
  apply,
  applyWithEvents,
  buildCatalog,
  expectRejected,
  handSize,
  passAllSpecials,
  startGame,
} from './helpers.js';

describe('special turns', () => {
  it('goes around once in seat order and then opens comment selection', () => {
    let state = startGame(3);
    expect(state.specialTurn.currentPlayerId).toBe('p1');
    state = apply(state, { type: 'passSpecial', actorId: 'p1' });
    expect(state.specialTurn.currentPlayerId).toBe('p2');
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    expect(state.specialTurn.currentPlayerId).toBe('p3');
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.phase).toBe('COMMENT_SELECTION');
    expect(Object.keys(state.selections).sort()).toEqual(['p1', 'p2', 'p3']);
  });

  it('rejects out-of-turn passes and unknown players without changing state', () => {
    const state = startGame(3);
    expectRejected(state, { type: 'passSpecial', actorId: 'p2' }, 'NOT_YOUR_TURN');
    expectRejected(state, { type: 'passSpecial', actorId: 'ghost' }, 'UNKNOWN_PLAYER');
    expectRejected(state, { type: 'passSpecial', actorId: 'constructor' }, 'UNKNOWN_PLAYER');
  });

  it('rejects passing outside the special phase', () => {
    const state = passAllSpecials(startGame(3));
    expectRejected(state, { type: 'passSpecial', actorId: 'p1' }, 'INVALID_PHASE');
  });
});

describe('voluntary draw', () => {
  it('T07: draws one card on own turn without ending the turn', () => {
    const state = startGame(3);
    const { state: next, events } = applyWithEvents(state, { type: 'drawCard', actorId: 'p1' });
    expect(handSize(next, 'p1')).toBe(7);
    expect(next.specialTurn.currentPlayerId).toBe('p1');
    expect(events).toContainEqual({
      type: 'cardsDrawn',
      playerId: 'p1',
      count: 1,
      reason: 'voluntary',
    });
  });

  it('T07: allows only one voluntary draw per round across phases', () => {
    let state = apply(startGame(3), { type: 'drawCard', actorId: 'p1' });
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'DRAW_ALREADY_USED');
    state = passAllSpecials(state);
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'DRAW_ALREADY_USED');
    state = apply(state, { type: 'drawCard', actorId: 'p2' });
    expect(handSize(state, 'p2')).toBe(7);
  });

  it('rejects drawing on another player’s turn', () => {
    expectRejected(startGame(3), { type: 'drawCard', actorId: 'p2' }, 'NOT_YOUR_TURN');
  });

  it('T07: a card drawn during selection can be played the same round', () => {
    // Exactly one special per player, so the draw pile holds only comments.
    let state = passAllSpecials(startGame(3, { catalog: buildCatalog({ specials: 3 }) }));
    state = apply(state, { type: 'drawCard', actorId: 'p2' });
    const drawn = state.hands.p2?.at(-1) ?? '';
    expect(state.cards[drawn]?.kind).toBe('comment');
    state = apply(state, { type: 'selectComment', actorId: 'p2', instanceIds: [drawn] });
    state = apply(state, { type: 'lockComment', actorId: 'p2' });
    expect(state.selections.p2).toMatchObject({ instanceIds: [drawn], locked: true });
  });

  it('rejects drawing after the selection is locked', () => {
    let state = passAllSpecials(startGame(3));
    const card = state.hands.p1?.find((id) => state.cards[id]?.kind === 'comment') ?? '';
    state = apply(state, { type: 'selectComment', actorId: 'p1', instanceIds: [card] });
    state = apply(state, { type: 'lockComment', actorId: 'p1' });
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'SELECTION_LOCKED');
  });

  it('rejects the draw when neither draw pile nor discard has cards', () => {
    const state = startGame(3, { catalog: buildCatalog({ comments: 15, specials: 3 }) });
    expect(state.drawPile).toHaveLength(0);
    expectRejected(state, { type: 'drawCard', actorId: 'p1' }, 'NO_CARDS_AVAILABLE');
  });
});
