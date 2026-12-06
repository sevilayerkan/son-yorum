import { describe, expect, it } from 'vitest';
import { cloneState, toPrivateView, toPublicView, type GameState } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  expectRejected,
  firstComment,
  lockFirstComment,
  passAllSpecials,
  startGame,
} from './helpers.js';

function specialIn(state: GameState, playerId: string): string {
  return state.hands[playerId]?.find((id) => state.cards[id]?.kind === 'special') ?? '';
}

/** Moves every comment out of the player's hand into the discard pile. */
function withoutComments(state: GameState, playerId: string): GameState {
  const next = cloneState(state);
  const hand = next.hands[playerId] ?? [];
  const comments = hand.filter((id) => next.cards[id]?.kind === 'comment');
  next.hands[playerId] = hand.filter((id) => !comments.includes(id));
  next.discardPile.push(...comments);
  return next;
}

describe('comment selection', () => {
  it('rejects selecting a special card or more than one card', () => {
    const state = passAllSpecials(startGame(3));
    expectRejected(
      state,
      { type: 'selectComment', actorId: 'p1', instanceIds: [specialIn(state, 'p1')] },
      'INVALID_SELECTION',
    );
    const comments = state.hands.p1?.filter((id) => state.cards[id]?.kind === 'comment') ?? [];
    expectRejected(
      state,
      { type: 'selectComment', actorId: 'p1', instanceIds: comments.slice(0, 2) },
      'INVALID_SELECTION',
    );
  });

  it('T23: rejects selecting another player’s card', () => {
    const state = passAllSpecials(startGame(3));
    expectRejected(
      state,
      { type: 'selectComment', actorId: 'p1', instanceIds: [firstComment(state, 'p2')] },
      'CARD_NOT_IN_HAND',
    );
    expectRejected(
      state,
      { type: 'selectComment', actorId: 'p1', instanceIds: ['card-99999'] },
      'CARD_NOT_IN_HAND',
    );
  });

  it('lets a player lock a comment on the opening turn, before any special card', () => {
    let state = startGame(3);
    const chosen = firstComment(state, 'p1');
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p2',
      instanceIds: [firstComment(state, 'p2')],
    });
    state = apply(state, { type: 'lockComment', actorId: 'p2' });
    state = apply(state, { type: 'selectComment', actorId: 'p1', instanceIds: [chosen] });
    state = apply(state, { type: 'lockComment', actorId: 'p1' });
    expect(state.phase).toBe('SPECIAL_TURNS');
    expect(state.turn.currentPlayerId).toBeNull();
    expect(state.selections.p1).toMatchObject({ commentIds: [chosen], locked: true });
    expect(state.hands.p1).toContain(chosen);
    expect(toPublicView(state).players.find((player) => player.id === 'p1')?.selectionStatus).toBe(
      'locked',
    );
    expect(toPublicView(state).revealedEntries).toEqual([]);
  });

  it('allows changing the selection until it is locked', () => {
    let state = passAllSpecials(startGame(3));
    const comments = state.hands.p1?.filter((id) => state.cards[id]?.kind === 'comment') ?? [];
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [comments[0] ?? ''],
    });
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [comments[1] ?? ''],
    });
    expect(state.selections.p1?.commentIds).toEqual([comments[1]]);
    state = apply(state, { type: 'lockComment', actorId: 'p1' });
    expectRejected(
      state,
      { type: 'selectComment', actorId: 'p1', instanceIds: [comments[0] ?? ''] },
      'SELECTION_LOCKED',
    );
  });

  it('rejects locking without a selection', () => {
    const state = passAllSpecials(startGame(3));
    expectRejected(state, { type: 'lockComment', actorId: 'p1' }, 'NO_SELECTION');
  });

  it('reveals only after everyone has locked or passed', () => {
    let state = passAllSpecials(startGame(3));
    state = lockFirstComment(state, 'p1');
    state = apply(state, { type: 'passComment', actorId: 'p2' });
    expect(state.phase).toBe('COMMENT_SELECTION');
    const chosen = firstComment(state, 'p3');
    state = apply(state, { type: 'selectComment', actorId: 'p3', instanceIds: [chosen] });
    const { state: revealed, events } = applyWithEvents(state, {
      type: 'lockComment',
      actorId: 'p3',
    });
    expect(revealed.phase).toBe('DISCUSSION');
    expect(Object.keys(revealed.table).sort()).toEqual(['p1', 'p3']);
    expect(revealed.hands.p3).not.toContain(chosen);
    expect(events.find((e) => e.type === 'commentsRevealed')).toBeDefined();
  });

  it('T30: a passing player does not compete and keeps the hand', () => {
    let state = passAllSpecials(startGame(3));
    const before = [...(state.hands.p2 ?? [])];
    state = apply(state, { type: 'passComment', actorId: 'p2' });
    expectRejected(state, { type: 'passComment', actorId: 'p2' }, 'SELECTION_LOCKED');
    state = lockFirstComment(lockFirstComment(state, 'p1'), 'p3');
    expect(state.table.p2).toBeUndefined();
    expect(state.hands.p2).toEqual(before);
  });

  it('T30: a player without comments may draw, then pass', () => {
    let state = withoutComments(passAllSpecials(startGame(3)), 'p2');
    state = apply(state, { type: 'drawCard', actorId: 'p2' });
    state = apply(state, { type: 'passComment', actorId: 'p2' });
    expect(state.selections.p2?.passed).toBe(true);
  });
});

describe('privacy projections', () => {
  it('T04: public view leaks no hand or selection content before reveal', () => {
    let state = passAllSpecials(startGame(3));
    const chosen = firstComment(state, 'p1');
    state = apply(state, { type: 'selectComment', actorId: 'p1', instanceIds: [chosen] });
    state = apply(state, { type: 'lockComment', actorId: 'p1' });

    const publicJson = JSON.stringify(toPublicView(state));
    const allHandCards = Object.values(state.hands).flat();
    for (const id of allHandCards) {
      expect(publicJson).not.toContain(`"${id}"`);
      expect(publicJson).not.toContain(`"${state.cards[id]?.contentId ?? ''}"`);
    }
    expect(toPublicView(state).players.find((p) => p.id === 'p1')?.selectionStatus).toBe('locked');

    const otherView = JSON.stringify(toPrivateView(state, 'p2'));
    expect(otherView).not.toContain(`"${chosen}"`);
  });

  it('private view contains only the viewer’s own cards', () => {
    const state = startGame(3);
    const view = toPrivateView(state, 'p2');
    expect(view.hand.map((c) => c.instanceId)).toEqual(state.hands.p2);
    const others = [...(state.hands.p1 ?? []), ...(state.hands.p3 ?? [])];
    const json = JSON.stringify(view);
    for (const id of others) expect(json).not.toContain(`"${id}"`);
  });

  it('shows revealed entries with player names after reveal', () => {
    let state = passAllSpecials(startGame(3));
    for (const id of ['p1', 'p2', 'p3']) state = lockFirstComment(state, id);
    const view = toPublicView(state);
    expect(view.revealedEntries.map((e) => e.playerId).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(view.revealedEntries.every((e) => e.cards.length === 1)).toBe(true);
  });

  it('lists allowed actions for the current situation', () => {
    const state = startGame(3);
    expect(toPrivateView(state, 'p1').allowedActions).toEqual([
      'passSpecial',
      'drawCard',
      'passComment',
      'exchangeSpecial',
      'selectComment',
      'reportLast',
    ]);
    expect(toPrivateView(state, 'p2').allowedActions).toEqual([
      'passSpecial',
      'drawCard',
      'passComment',
      'exchangeSpecial',
      'selectComment',
      'reportLast',
    ]);
  });
});
