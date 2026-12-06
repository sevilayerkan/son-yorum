import { describe, expect, it } from 'vitest';
import { toPrivateView } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  buildCatalog,
  expectRejected,
  fullCatalog,
  give,
  handSize,
  passAllSpecials,
  startGame,
} from './helpers.js';

describe('special turns', () => {
  it('lets anyone pass, and opens comments once everyone has', () => {
    let state = startGame(3);
    expect(state.turn.currentPlayerId).toBeNull();
    state = apply(state, { type: 'passSpecial', actorId: 'p2' });
    expect(state.phase).toBe('SPECIAL_TURNS');
    state = apply(state, { type: 'passSpecial', actorId: 'p1' });
    state = apply(state, { type: 'passSpecial', actorId: 'p3' });
    expect(state.phase).toBe('COMMENT_SELECTION');
    expect(Object.keys(state.selections).sort()).toEqual(['p1', 'p2', 'p3']);
  });

  it('rejects a second pass and unknown players without changing state', () => {
    const state = startGame(3);
    const once = apply(state, { type: 'passSpecial', actorId: 'p2' });
    expectRejected(once, { type: 'passSpecial', actorId: 'p2' }, 'INVALID_PHASE');
    expectRejected(state, { type: 'passSpecial', actorId: 'ghost' }, 'UNKNOWN_PLAYER');
    expectRejected(state, { type: 'passSpecial', actorId: 'constructor' }, 'UNKNOWN_PLAYER');
  });

  it('rejects passing outside the special phase', () => {
    const state = passAllSpecials(startGame(3));
    expectRejected(state, { type: 'passSpecial', actorId: 'p1' }, 'INVALID_PHASE');
  });

  it('BUG-001: passing is final for active specials but reactive defense stays available', () => {
    const attack = give(startGame(3, { catalog: fullCatalog(4) }), 'p1', 'attack_two');
    const shield = give(attack.state, 'p2', 'shield');
    let state = apply(shield.state, { type: 'passSpecial', actorId: 'p2' });
    const block = give(state, 'p2', 'block');
    expectRejected(
      block.state,
      { type: 'playSpecial', actorId: 'p2', instanceId: block.id, targetId: 'p3' },
      'INVALID_PHASE',
    );
    expect(toPrivateView(block.state, 'p2').playableSpecialIds).not.toContain(block.id);

    state = apply(block.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: attack.id,
      targetId: 'p2',
    });
    state = apply(state, {
      type: 'respondAttack',
      actorId: 'p2',
      action: 'shield',
      instanceId: shield.id,
    });
    expect(state.pendingAttack).toBeNull();
    expect(state.discardPile).toEqual(expect.arrayContaining([attack.id, shield.id]));
  });
});

describe('voluntary draw', () => {
  it('T07: draws one card on own turn without ending the turn', () => {
    const state = startGame(3);
    const { state: next, events } = applyWithEvents(state, { type: 'drawCard', actorId: 'p1' });
    expect(handSize(next, 'p1')).toBe(7);
    expect(next.phase).toBe('SPECIAL_TURNS');
    expect(next.turn.currentPlayerId).toBeNull();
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

  it('lets another player draw during the same hand', () => {
    const state = apply(startGame(3), { type: 'drawCard', actorId: 'p2' });
    expect(handSize(state, 'p2')).toBe(7);
    expect(state.phase).toBe('SPECIAL_TURNS');
  });

  it('T07: a card drawn during selection can be played the same round', () => {
    // Exactly one special per player, so the draw pile holds only comments.
    let state = passAllSpecials(startGame(3, { catalog: buildCatalog({ specials: 3 }) }));
    state = apply(state, { type: 'drawCard', actorId: 'p2' });
    const drawn = state.hands.p2?.at(-1) ?? '';
    expect(state.cards[drawn]?.kind).toBe('comment');
    state = apply(state, { type: 'selectComment', actorId: 'p2', instanceIds: [drawn] });
    state = apply(state, { type: 'lockComment', actorId: 'p2' });
    expect(state.selections.p2).toMatchObject({ commentIds: [drawn], locked: true });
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
