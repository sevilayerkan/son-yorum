import { describe, expect, it } from 'vitest';
import { awaitedActions, reduce, toPublicView, type GameState } from '../src/index.js';
import {
  apply,
  applyWithEvents,
  buildCatalog,
  commentsOf,
  expectRejected,
  fullCatalog,
  give,
  handSize,
  keepOnly,
  lockAll,
  lockFirstComment,
  passAllSpecials,
  playToDiscussion,
  skipToNextRound,
  startGame,
} from './helpers.js';

function setup(players = 3): GameState {
  return startGame(players, { catalog: fullCatalog(6) });
}

describe('late join', () => {
  it('T17: an approved player joins at the next round with 5 comments + 1 special', () => {
    let state = apply(setup(), {
      type: 'approveJoin',
      actorId: 'p1',
      playerId: 'late',
      nickname: 'Geç Kalan',
    });
    expect(state.pendingJoins).toEqual([{ id: 'late', nickname: 'Geç Kalan' }]);
    expect(toPublicView(state).pendingJoins).toEqual([{ id: 'late', nickname: 'Geç Kalan' }]);
    expect(state.players.late).toBeUndefined();

    const { state: next, events } = applyWithEvents(
      apply(lockAll(passAllSpecials(state)), { type: 'skipWinner', actorId: 'p1' }),
      { type: 'nextRound', actorId: 'p1' },
    );
    state = next;
    expect(events).toContainEqual({ type: 'playerJoined', playerId: 'late' });
    expect(state.seatOrder.at(-1)).toBe('late');
    const hand = state.hands.late ?? [];
    expect(hand.filter((id) => state.cards[id]?.kind === 'comment')).toHaveLength(5);
    expect(hand.filter((id) => state.cards[id]?.kind === 'special')).toHaveLength(1);
    expect(state.pendingJoins).toEqual([]);
  });

  it('rejects non-owners, duplicates, a full room and joins after the first rank', () => {
    const state = setup();
    const approve = { type: 'approveJoin', actorId: 'p1', playerId: 'x', nickname: 'X' } as const;
    expectRejected(state, { ...approve, actorId: 'p2' }, 'NOT_OWNER');
    expectRejected(state, { ...approve, playerId: 'p2' }, 'INVALID_PLAYERS');
    expectRejected(startGame(16), { ...approve }, 'ROOM_FULL');

    const ranked = playToDiscussion(keepOnly(state, 'p2', [commentsOf(state, 'p2')[0] ?? '']));
    const after = apply(ranked, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' });
    expect(after.rankings).toEqual(['p2']);
    expectRejected(after, approve, 'JOIN_CLOSED');
  });

  it('waits while there are not enough cards to deal', () => {
    let state = startGame(3, { catalog: buildCatalog({ comments: 15, specials: 3 }) });
    state = apply(state, { type: 'approveJoin', actorId: 'p1', playerId: 'late', nickname: 'L' });
    state = skipToNextRound(state);
    expect(state.pendingJoins).toHaveLength(1);
    expect(state.players.late).toBeUndefined();
  });
});

describe('leaving', () => {
  it('a leaver is marked DNF, loses the hand and is ranked last at the end', () => {
    let state = setup();
    const hand = [...(state.hands.p2 ?? [])];
    state = apply(state, { type: 'passSpecial', actorId: 'p1' });
    state = apply(state, { type: 'leaveGame', actorId: 'p2' });
    expect(state.players.p2?.status).toBe('left');
    expect(state.discardPile).toEqual(expect.arrayContaining(hand));
    expect(state.turn.currentPlayerId).toBeNull();

    state = apply(state, { type: 'leaveGame', actorId: 'p3' });
    expect(state.phase).toBe('FINISHED');
    expect(state.rankings).toEqual(['p1', 'p3', 'p2']);
    expect(state.players.p2?.rank).toBe(3);
  });

  it('the owner must hand over ownership first', () => {
    expectRejected(setup(), { type: 'leaveGame', actorId: 'p1' }, 'OWNER_MUST_TRANSFER');
  });

  it('an attack target leaving cancels the chain', () => {
    const lynch = give(setup(4), 'p1', 'attack_two');
    let state = apply(lynch.state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: lynch.id,
      targetId: 'p2',
    });
    state = apply(state, { type: 'leaveGame', actorId: 'p2' });
    expect(state.pendingAttack).toBeNull();
    expect(state.discardPile).toContain(lynch.id);
    expect(state.turn.currentPlayerId).toBeNull();
  });

  it('the last selecting player leaving triggers the reveal', () => {
    let state = passAllSpecials(setup(4));
    for (const id of ['p1', 'p2', 'p3']) state = lockFirstComment(state, id);
    state = apply(state, { type: 'leaveGame', actorId: 'p4' });
    expect(['NOTE_WINDOW', 'DISCUSSION']).toContain(state.phase);
    expect(state.table.p4).toBeUndefined();
  });
});

describe('ownership', () => {
  it('the owner can hand over control; the new owner runs the round', () => {
    let state = apply(setup(), { type: 'transferOwner', actorId: 'p1', newOwnerId: 'p3' });
    expect(state.ownerId).toBe('p3');
    state = playToDiscussion(state);
    expectRejected(state, { type: 'skipWinner', actorId: 'p1' }, 'NOT_OWNER');
    expect(apply(state, { type: 'skipWinner', actorId: 'p3' }).phase).toBe('ROUND_END');
    expectRejected(
      setup(),
      { type: 'transferOwner', actorId: 'p1', newOwnerId: 'ghost' },
      'INVALID_TARGET',
    );
  });
});

describe('automatic actions', () => {
  it('passes a special turn and accepts an attack', () => {
    let state = setup();
    state = apply(state, { type: 'autoAct', actorId: 'p1' });
    expect(state.turn.actedPlayerIds).toContain('p1');
    expect(state.turn.currentPlayerId).toBeNull();
    const lynch = give(state, 'p2', 'attack_two');
    state = apply(lynch.state, {
      type: 'playSpecial',
      actorId: 'p2',
      instanceId: lynch.id,
      targetId: 'p3',
    });
    const before = handSize(state, 'p3');
    state = apply(state, { type: 'autoAct', actorId: 'p3' });
    expect(handSize(state, 'p3')).toBe(before + 2);
    expect(state.turn.currentPlayerId).toBeNull();
  });

  it('passes a pending selection and refuses players who are not awaited', () => {
    let state = passAllSpecials(setup());
    state = lockFirstComment(state, 'p1');
    expectRejected(state, { type: 'autoAct', actorId: 'p1' }, 'NOTHING_TO_DO');
    state = apply(state, { type: 'autoAct', actorId: 'p2' });
    expect(state.selections.p2?.passed).toBe(true);
  });

  it('keeps the old comment for a note target and discards a random card for a pin win', () => {
    let state = passAllSpecials(setup());
    const note = give(state, 'p1', 'note');
    state = lockAll(note.state);
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: note.id,
      targetId: 'p2',
    });
    const entry = state.table.p2?.commentIds;
    if (state.noteReselect) {
      state = apply(state, { type: 'autoAct', actorId: 'p2' });
      expect(state.table.p2?.commentIds).toEqual(entry);
      expect(state.noteReselect).toBeNull();
    }

    let pinned = passAllSpecials(setup());
    const pin = give(pinned, 'p1', 'pin');
    pinned = apply(pin.state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [commentsOf(pin.state, 'p1')[0] ?? ''],
      pinId: pin.id,
    });
    pinned = lockAll(apply(pinned, { type: 'lockComment', actorId: 'p1' }));
    while (pinned.phase === 'NOTE_WINDOW') {
      pinned = apply(pinned, { type: 'autoAct', actorId: pinned.turn.currentPlayerId ?? '' });
    }
    pinned = apply(pinned, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    const size = handSize(pinned, 'p1');
    pinned = apply(pinned, { type: 'autoAct', actorId: 'p1' });
    expect(pinned.phase).toBe('ROUND_END');
    expect(handSize(pinned, 'p1')).toBe(size - 1);
  });

  it('never acts on behalf of the owner in discussion', () => {
    expectRejected(playToDiscussion(setup()), { type: 'autoAct', actorId: 'p1' }, 'NOTHING_TO_DO');
  });
});

describe('wait clock', () => {
  it('keeps one clock while the hand is open and does not restart when someone passes', () => {
    const state = setup();
    expect(
      awaitedActions(state)
        .map((action) => action.playerId)
        .sort(),
    ).toEqual(['p1', 'p2', 'p3']);
    const later = reduce(
      state,
      { type: 'passSpecial', actorId: 'p1' },
      { now: state.awaitStartedAt + 5000 },
    );
    if (!later.ok) throw new Error('pass failed');
    expect(later.state.awaitStartedAt).toBe(state.awaitStartedAt);

    let selecting = passAllSpecials(state);
    const started = selecting.awaitStartedAt;
    const locked = reduce(
      selecting,
      {
        type: 'selectComment',
        actorId: 'p1',
        instanceIds: [commentsOf(selecting, 'p1')[0] ?? ''],
      },
      { now: started + 9000 },
    );
    if (!locked.ok) throw new Error('select failed');
    selecting = locked.state;
    expect(selecting.awaitStartedAt).toBe(started);
  });
});
