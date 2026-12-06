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
  lockAll,
  passAllNotes,
  passAllSpecials,
  startGame,
  withStatus,
} from './helpers.js';

/** Selection phase where nobody but `noteHolder` (if any) holds a Topluluk notu. */
function selecting(players = 3): GameState {
  const state = passAllSpecials(startGame(players, { catalog: fullCatalog(6) }));
  const next = cloneState(state);
  for (const playerId of next.seatOrder) {
    const hand = next.hands[playerId] ?? [];
    const notes = hand.filter((id) => next.cards[id]?.effectId === 'note');
    next.hands[playerId] = hand.filter((id) => !notes.includes(id));
    next.discardPile.push(...notes);
  }
  return next;
}

function lockOthers(state: GameState, except: string): GameState {
  let current = state;
  for (const playerId of current.seatOrder) {
    if (playerId !== except && current.phase === 'COMMENT_SELECTION') {
      const [first] = commentsOf(current, playerId);
      current = apply(current, {
        type: 'selectComment',
        actorId: playerId,
        instanceIds: [first ?? ''],
      });
      current = apply(current, { type: 'lockComment', actorId: playerId });
    }
  }
  return current;
}

describe('Klavye delikanlısı (keyboard)', () => {
  it('enters a custom comment; winning costs only the keyboard card', () => {
    const kb = give(selecting(), 'p1', 'keyboard');
    let state = apply(kb.state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [],
      keyboard: { instanceId: kb.id, text: '  Benim yorumum  ' },
    });
    state = apply(state, { type: 'lockComment', actorId: 'p1' });
    state = lockOthers(state, 'p1');
    expect(state.phase).toBe('DISCUSSION');
    const entry = toPublicView(state).revealedEntries.find((e) => e.playerId === 'p1');
    expect(entry).toMatchObject({ keyboardText: 'Benim yorumum', cards: [] });

    const before = handSize(kb.state, 'p1');
    const won = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    expect(handSize(won, 'p1')).toBe(before - 1);
    const lost = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' });
    expect(handSize(lost, 'p1')).toBe(before);
  });

  it('validates the text and replaces, not adds to, the comment', () => {
    const kb = give(selecting(), 'p1', 'keyboard');
    const base = { type: 'selectComment' as const, actorId: 'p1', instanceIds: [] as string[] };
    expectRejected(
      kb.state,
      { ...base, keyboard: { instanceId: kb.id, text: '   ' } },
      'INVALID_TEXT',
    );
    expectRejected(
      kb.state,
      { ...base, keyboard: { instanceId: kb.id, text: 'ş'.repeat(201) } },
      'INVALID_TEXT',
    );
    expect(
      apply(kb.state, { ...base, keyboard: { instanceId: kb.id, text: 'ş'.repeat(200) } })
        .selections.p1?.keyboard?.text,
    ).toHaveLength(200);
    const emoji = '👍🏽';
    apply(kb.state, { ...base, keyboard: { instanceId: kb.id, text: emoji.repeat(200) } });
    expectRejected(
      kb.state,
      { ...base, keyboard: { instanceId: kb.id, text: emoji.repeat(201) } },
      'INVALID_TEXT',
    );
    expectRejected(
      kb.state,
      {
        ...base,
        instanceIds: [commentsOf(kb.state, 'p1')[0] ?? ''],
        keyboard: { instanceId: kb.id, text: 'x' },
      },
      'INVALID_SELECTION',
    );
  });
});

describe('Flood', () => {
  function floodEntry(): { state: GameState; floodId: string; before: number } {
    const flood = give(selecting(), 'p1', 'flood');
    const [a, b] = commentsOf(flood.state, 'p1');
    let state = apply(flood.state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [a ?? '', b ?? ''],
      floodId: flood.id,
    });
    state = apply(state, { type: 'lockComment', actorId: 'p1' });
    return {
      state: lockOthers(state, 'p1'),
      floodId: flood.id,
      before: handSize(flood.state, 'p1'),
    };
  }

  it('T11: winning sheds both comments; losing replaces both', () => {
    const { state, before } = floodEntry();
    expect(toPublicView(state).revealedEntries.find((e) => e.playerId === 'p1')).toMatchObject({
      flood: true,
    });
    expect(
      handSize(apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' }), 'p1'),
    ).toBe(before - 3);
    expect(
      handSize(apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' }), 'p1'),
    ).toBe(before - 1);
    expect(handSize(apply(state, { type: 'skipWinner', actorId: 'p1' }), 'p1')).toBe(before - 1);
  });

  it('needs exactly two comments', () => {
    const flood = give(selecting(), 'p1', 'flood');
    expectRejected(
      flood.state,
      {
        type: 'selectComment',
        actorId: 'p1',
        instanceIds: [commentsOf(flood.state, 'p1')[0] ?? ''],
        floodId: flood.id,
      },
      'INVALID_SELECTION',
    );
  });
});

describe('Başa sabitle (pin)', () => {
  function pinned(withFlood = false) {
    let state = selecting();
    const pin = give(state, 'p1', 'pin');
    state = pin.state;
    let floodId: string | undefined;
    if (withFlood) {
      const flood = give(state, 'p1', 'flood');
      state = flood.state;
      floodId = flood.id;
    }
    const [a, b] = commentsOf(state, 'p1');
    const before = handSize(state, 'p1');
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: withFlood ? [a ?? '', b ?? ''] : [a ?? ''],
      pinId: pin.id,
      ...(floodId === undefined ? {} : { floodId }),
    });
    state = apply(state, { type: 'lockComment', actorId: 'p1' });
    return { state: lockOthers(state, 'p1'), before, pinId: pin.id };
  }

  it('on a win the winner discards one more card of their choice', () => {
    const { state, before } = pinned();
    let won = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    expect(won.phase).toBe('RESOLUTION');
    expect(won.pendingPinPlayerId).toBe('p1');
    const extra = won.hands.p1?.[0] ?? '';
    expectRejected(won, { type: 'pinDiscard', actorId: 'p2', instanceId: extra }, 'NO_PIN_PENDING');
    expectRejected(won, { type: 'nextRound', actorId: 'p1' }, 'INVALID_PHASE');
    won = apply(won, { type: 'pinDiscard', actorId: 'p1', instanceId: extra });
    expect(won.phase).toBe('ROUND_END');
    expect(handSize(won, 'p1')).toBe(before - 3);
    expect(won.discardPile).toContain(extra);
  });

  it('is consumed without replacement when the round is lost', () => {
    const { state, before, pinId } = pinned();
    const lost = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p2' });
    expect(lost.phase).toBe('ROUND_END');
    expect(handSize(lost, 'p1')).toBe(before - 1);
    expect(lost.discardPile).toContain(pinId);
  });

  it('works together with Flood', () => {
    const { state, before } = pinned(true);
    let won = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    won = apply(won, { type: 'pinDiscard', actorId: 'p1', instanceId: won.hands.p1?.[0] ?? '' });
    expect(handSize(won, 'p1')).toBe(before - 5);
  });

  it('a pinned winner with an empty hand finishes without the extra step', () => {
    let state = selecting();
    const pin = give(state, 'p1', 'pin');
    const comment = commentsOf(pin.state, 'p1')[0] ?? '';
    state = keepOnly(pin.state, 'p1', [comment, pin.id]);
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p1',
      instanceIds: [comment],
      pinId: pin.id,
    });
    state = lockOthers(apply(state, { type: 'lockComment', actorId: 'p1' }), 'p1');
    expect(state.players.p1?.status).toBe('active');
    const won = apply(state, { type: 'chooseWinner', actorId: 'p1', winnerId: 'p1' });
    expect(won.phase).toBe('ROUND_END');
    expect(won.players.p1).toMatchObject({ status: 'finished', rank: 1 });
  });
});

describe('Topluluk notu (note)', () => {
  function withNote(players = 3): { state: GameState; noteId: string } {
    const note = give(selecting(players), 'p1', 'note');
    const state = lockAll(note.state);
    expect(state.phase).toBe('NOTE_WINDOW');
    expect(state.turn.currentPlayerId).toBe('p1');
    return { state, noteId: note.id };
  }

  it('the target re-picks a comment which is revealed again; the old one is discarded', () => {
    const { state: start, noteId } = withNote();
    const old = start.table.p2?.commentIds[0] ?? '';
    let state = apply(start, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: noteId,
      targetId: 'p2',
    });
    expect(toPublicView(state).noteTargetId).toBe('p2');
    expectRejected(state, { type: 'passNote', actorId: 'p1' }, 'NOTE_PENDING');
    const replacement = commentsOf(state, 'p2')[0] ?? '';
    const { state: after, events } = applyWithEvents(state, {
      type: 'reselectComment',
      actorId: 'p2',
      instanceId: replacement,
    });
    state = after;
    expect(state.table.p2?.commentIds).toEqual([replacement]);
    expect(state.discardPile).toContain(old);
    expect(events.some((e) => e.type === 'commentReplaced')).toBe(true);
    expect(state.turn.currentPlayerId).toBe('p2');
    state = passAllNotes(state);
    expect(state.phase).toBe('DISCUSSION');
  });

  it('rejects self, players without an entry and protected players', () => {
    const note = give(selecting(), 'p1', 'note');
    let state = apply(note.state, { type: 'passComment', actorId: 'p3' });
    state = withStatus(state, 'verified', 'p2');
    state = lockAll(state);
    const play = { type: 'playSpecial', actorId: 'p1', instanceId: note.id } as const;
    expectRejected(state, { ...play, targetId: 'p1' }, 'INVALID_TARGET');
    expectRejected(state, { ...play, targetId: 'p3' }, 'INVALID_TARGET');
    expectRejected(state, { ...play, targetId: 'p2' }, 'TARGET_PROTECTED');
  });

  it('auto-uses the draw right when the target has no comment, else keeps the old one', () => {
    const note = give(selecting(), 'p1', 'note');
    const only = commentsOf(note.state, 'p2')[0] ?? '';
    let state = keepOnly(note.state, 'p2', [only]);
    state = lockAll(state);
    const special = cloneState(state);
    const topSpecial = special.drawPile.findIndex((id) => special.cards[id]?.kind === 'special');
    const [moved] = special.drawPile.splice(topSpecial, 1);
    if (moved) special.drawPile.push(moved);
    const kept = applyWithEvents(special, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: note.id,
      targetId: 'p2',
    });
    expect(kept.events).toContainEqual({ type: 'noteKept', playerId: 'p2' });
    expect(kept.state.table.p2?.commentIds).toEqual([only]);
    expect(kept.state.voluntaryDrawUsedBy).toContain('p2');
    expect(kept.state.turn.currentPlayerId).toBe('p2');
  });

  it('on a Flood entry the note player chooses which comment changes', () => {
    let state = selecting();
    const note = give(state, 'p1', 'note');
    const flood = give(note.state, 'p2', 'flood');
    state = flood.state;
    const [a, b] = commentsOf(state, 'p2');
    state = apply(state, {
      type: 'selectComment',
      actorId: 'p2',
      instanceIds: [a ?? '', b ?? ''],
      floodId: flood.id,
    });
    state = lockAll(apply(state, { type: 'lockComment', actorId: 'p2' }));
    const play = {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: note.id,
      targetId: 'p2',
    } as const;
    expectRejected(state, play, 'INVALID_SELECTION');
    state = apply(state, { ...play, noteCommentId: b ?? '' });
    const replacement = commentsOf(state, 'p2')[0] ?? '';
    state = apply(state, { type: 'reselectComment', actorId: 'p2', instanceId: replacement });
    expect(state.table.p2?.commentIds).toEqual([a, replacement]);
  });

  it('replacing a keyboard comment turns it into a real comment', () => {
    let state = selecting();
    const note = give(state, 'p1', 'note');
    const kb = give(note.state, 'p2', 'keyboard');
    state = apply(kb.state, {
      type: 'selectComment',
      actorId: 'p2',
      instanceIds: [],
      keyboard: { instanceId: kb.id, text: 'Klavyeden' },
    });
    state = lockAll(apply(state, { type: 'lockComment', actorId: 'p2' }));
    state = apply(state, {
      type: 'playSpecial',
      actorId: 'p1',
      instanceId: note.id,
      targetId: 'p2',
    });
    const replacement = commentsOf(state, 'p2')[0] ?? '';
    state = apply(state, { type: 'reselectComment', actorId: 'p2', instanceId: replacement });
    expect(state.table.p2).toMatchObject({ keyboardText: null, commentIds: [replacement] });
  });

  it('is skipped when nobody can use a note, and blocked players skip it', () => {
    const state = lockAll(selecting());
    expect(state.phase).toBe('DISCUSSION');

    const blockedHolder = give(selecting(), 'p2', 'note');
    const blockedState = withStatus(blockedHolder.state, 'blocked', 'p2');
    expect(lockAll(blockedState).phase).toBe('DISCUSSION');
  });

  it('shadow banned players cannot play a note', () => {
    const note = give(selecting(), 'p1', 'note');
    const state = lockAll(withStatus(note.state, 'shadowBanned', 'p1'));
    expectRejected(
      state,
      { type: 'playSpecial', actorId: 'p1', instanceId: note.id, targetId: 'p2' },
      'SHADOW_BANNED',
    );
  });
});
