import { describe, expect, it } from 'vitest';
import {
  cloneState,
  reduce,
  shiftClocks,
  SPECIAL_EFFECT_IDS,
  toPrivateView,
  toPublicView,
  type GameState,
} from '../src/index.js';
import { apply, card, fail, give, legalStep, startGame } from './helpers.js';

function actorOf(state: GameState): string {
  if (state.turnPlayerId === null) throw new Error('no turn');
  return state.turnPlayerId;
}

function nextSeat(state: GameState, id: string): string {
  const index = state.seatOrder.indexOf(id);
  const next = (index + state.direction + state.seatOrder.length) % state.seatOrder.length;
  return state.seatOrder[next] ?? id;
}

function otherOf(state: GameState, id: string): string {
  const found = state.seatOrder.find(
    (seat) => seat !== id && state.players[seat]?.status === 'active',
  );
  if (found === undefined) throw new Error('no other player');
  return found;
}

function keepOnly(state: GameState, playerId: string, instanceId: string): void {
  const hand = state.hands[playerId] ?? [];
  state.discardPile.push(...hand.filter((id) => id !== instanceId));
  state.hands[playerId] = [instanceId];
}

describe('special cards', () => {
  it('refuses every special on another player’s turn without changing state', () => {
    const state = startGame(3, 2);
    const actor = actorOf(state);
    const other = otherOf(state, actor);
    for (const effect of SPECIAL_EFFECT_IDS) {
      const instanceId = give(state, other, effect);
      fail(state, { type: 'playSpecial', actorId: other, instanceId }, 'NOT_YOUR_TURN');
    }
    fail(
      state,
      { type: 'playComment', actorId: other, instanceIds: [card(state, other, 'comment')] },
      'NOT_YOUR_TURN',
    );
    fail(state, { type: 'drawCard', actorId: other }, 'NOT_YOUR_TURN');
  });

  it('plays each action and rejects Linç Savar and an empty Retweet', () => {
    for (const effect of SPECIAL_EFFECT_IDS) {
      let state = startGame(3, 30);
      const actor = actorOf(state);
      const instanceId = give(state, actor, effect);
      if (effect === 'shield') {
        fail(state, { type: 'playSpecial', actorId: actor, instanceId }, 'CARD_NOT_PLAYABLE');
        continue;
      }
      if (effect === 'retweet') {
        fail(state, { type: 'playSpecial', actorId: actor, instanceId }, 'NOTHING_TO_COPY');
        continue;
      }
      state = apply(state, { type: 'playSpecial', actorId: actor, instanceId });
      if (effect === 'keyboard') {
        expect(state.keyboard?.playerId).toBe(actor);
        continue;
      }
      if (effect === 'note') {
        expect(toPublicView(state).legalTargetIds).toEqual([]);
        fail(
          state,
          { type: 'confirmChoice', actorId: actor, targetId: otherOf(state, actor) },
          'INVALID_TARGET',
        );
        continue;
      }
      if (state.choice?.kind === 'flood') {
        const comments = (state.hands[actor] ?? []).filter(
          (id) => state.cards[id]?.kind === 'comment',
        );
        fail(
          state,
          { type: 'confirmChoice', actorId: actor, cardIds: comments.slice(0, 1) },
          'INVALID_SELECTION',
        );
        state = apply(state, {
          type: 'confirmChoice',
          actorId: actor,
          cardIds: comments.slice(0, 2),
        });
        expect(state.submissions[actor]?.flood).toBe(true);
        expect(state.submissions[actor]?.commentIds).toHaveLength(2);
        continue;
      }
      if (state.choice?.kind === 'pin') {
        const comment = (state.hands[actor] ?? []).find(
          (id) => state.cards[id]?.kind === 'comment',
        );
        if (comment === undefined) throw new Error('pin comment');
        state = apply(state, { type: 'confirmChoice', actorId: actor, cardIds: [comment] });
        expect(state.submissions[actor]?.pinned).toBe(true);
        continue;
      }
      if (state.choice?.kind === 'edit') {
        state = apply(state, { type: 'confirmChoice', actorId: actor, cardIds: [] });
        expect(state.choice).toBeNull();
        continue;
      }
      if (state.choice?.kind === 'unfollow') {
        const gift = (state.hands[actor] ?? []).find((id) => state.cards[id]?.kind === 'comment');
        const target = otherOf(state, actor);
        if (gift === undefined) throw new Error('gift');
        const before = state.hands[target]?.length ?? 0;
        state = apply(state, {
          type: 'confirmChoice',
          actorId: actor,
          targetId: target,
          cardIds: [gift],
        });
        expect(state.hands[target]).toContain(gift);
        expect(state.hands[target]?.length).toBe(before + 1);
        continue;
      }
      if (state.choice) {
        const target = otherOf(state, actor);
        fail(state, { type: 'confirmChoice', actorId: actor, targetId: actor }, 'INVALID_TARGET');
        state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: target });
        expect(state.choice).toBeNull();
        continue;
      }
      if (effect === 'reverse') expect(state.direction).toBe(-1);
      if (effect === 'verified') expect(state.verified).toContain(actor);
      if (effect === 'trend') expect(state.phase).toBe('TURN');
    }
  });

  it('keeps protected, offline, and stacked players out of the target list', () => {
    let state = startGame(3, 7);
    const protectedId = actorOf(state);
    state = apply(state, {
      type: 'playSpecial',
      actorId: protectedId,
      instanceId: give(state, protectedId, 'verified'),
    });
    const actor = actorOf(state);
    const third = state.seatOrder.find((id) => id !== actor && id !== protectedId) ?? actor;
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'block'),
    });
    expect(toPublicView(state).legalTargetIds).not.toContain(protectedId);
    expect(toPublicView(state).legalTargetIds).not.toContain(actor);
    expect(toPublicView(state, new Set([actor])).legalTargetIds).not.toContain(third);
    fail(
      state,
      { type: 'confirmChoice', actorId: actor, targetId: protectedId },
      'TARGET_PROTECTED',
    );
    expect(toPublicView(state).legalTargetIds).toContain(third);
  });

  it('rejects a second Engelle on a player who is already blocked', () => {
    let state = startGame(3, 71);
    const actor = actorOf(state);
    const target =
      state.seatOrder.find((id) => id !== actor && id !== nextSeat(state, actor)) ?? actor;
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'block'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: target });
    expect(state.blocks).toContain(target);
    const again = actorOf(state);
    state = apply(state, {
      type: 'playSpecial',
      actorId: again,
      instanceId: give(state, again, 'block'),
    });
    expect(toPublicView(state).legalTargetIds).not.toContain(target);
    fail(state, { type: 'confirmChoice', actorId: again, targetId: target }, 'INVALID_TARGET');
  });

  it('cancels a stacked attack without writing Retweet memory, then remembers an accepted attack', () => {
    let state = startGame(3, 8);
    const actor = actorOf(state);
    const target = otherOf(state, actor);
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'attack_two'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: target });
    expect(state.pendingAttack?.total).toBe(2);
    expect(state.retweetMemory).toBeNull();
    const redirect = otherOf(state, target);
    state = apply(state, {
      type: 'respondAttack',
      actorId: target,
      action: 'redirect',
      instanceId: give(state, target, 'attack_four'),
      targetId: redirect,
    });
    expect(state.pendingAttack?.total).toBe(6);
    expect(state.pendingAttack?.targetId).toBe(redirect);
    expect(state.retweetMemory).toBeNull();
    state = apply(state, {
      type: 'respondAttack',
      actorId: redirect,
      action: 'shield',
      instanceId: give(state, redirect, 'shield'),
    });
    expect(state.pendingAttack).toBeNull();
    expect(state.retweetMemory).toBeNull();

    const next = actorOf(state);
    const victim = otherOf(state, next);
    state = apply(state, {
      type: 'playSpecial',
      actorId: next,
      instanceId: give(state, next, 'attack_two'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: next, targetId: victim });
    const before = state.hands[victim]?.length ?? 0;
    state = apply(state, { type: 'respondAttack', actorId: victim, action: 'accept' });
    expect(state.retweetMemory).toBe('attack_two');
    expect(state.hands[victim]?.length).toBe(before + 2);
  });

  it('copies the remembered effect and does not update memory when Retweet is the last card', () => {
    let state = startGame(3, 9);
    const first = actorOf(state);
    state = apply(state, {
      type: 'playSpecial',
      actorId: first,
      instanceId: give(state, first, 'verified'),
    });
    expect(state.retweetMemory).toBe('verified');
    const actor = actorOf(state);
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'retweet'),
    });
    expect(state.verified).toContain(actor);

    let last = startGame(2, 10);
    const finisher = actorOf(last);
    const retweet = give(last, finisher, 'retweet');
    keepOnly(last, finisher, retweet);
    last = apply(last, { type: 'playSpecial', actorId: finisher, instanceId: retweet });
    expect(last.players[finisher]?.status).toBe('finished');
    expect(last.retweetMemory).toBeNull();
  });
});

describe('last card, privacy, and accounting', () => {
  it('finishes on a last-card transfer and leaves the target hand alone', () => {
    for (const effect of ['unfollow', 'hacked'] as const) {
      let state = startGame(3, 12);
      const actor = actorOf(state);
      const target = otherOf(state, actor);
      const instanceId = give(state, actor, effect);
      keepOnly(state, actor, instanceId);
      const targetHand = [...(state.hands[target] ?? [])];
      state = apply(state, { type: 'playSpecial', actorId: actor, instanceId });
      expect(state.players[actor]?.status).toBe('finished');
      expect(state.hands[target]).toEqual(targetHand);
      expect(state.hands[actor]).toHaveLength(0);
    }
  });

  it('lets a lone Edit finish without a refill, and still requires Flood and pin comments', () => {
    let state = startGame(2, 13);
    const actor = actorOf(state);
    const edit = give(state, actor, 'edit');
    keepOnly(state, actor, edit);
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: edit });
    state = apply(state, { type: 'confirmChoice', actorId: actor, cardIds: [] });
    expect(state.players[actor]?.status).toBe('finished');
    expect(state.hands[actor]).toHaveLength(0);

    const flood = startGame(2, 14);
    const flooder = actorOf(flood);
    const floodId = give(flood, flooder, 'flood');
    keepOnly(flood, flooder, floodId);
    fail(flood, { type: 'playSpecial', actorId: flooder, instanceId: floodId }, 'NOT_ENOUGH_CARDS');

    const pin = startGame(2, 15);
    const pinner = actorOf(pin);
    const pinId = give(pin, pinner, 'pin');
    keepOnly(pin, pinner, pinId);
    fail(pin, { type: 'playSpecial', actorId: pinner, instanceId: pinId }, 'NOT_ENOUGH_CARDS');
  });

  it('hides a keyboard draft and a locked comment until reveal', () => {
    let state = startGame(3, 16);
    const actor = actorOf(state);
    const secret = 'gizli taslak metni';
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'keyboard'),
    });
    state = apply(state, { type: 'saveKeyboard', actorId: actor, text: secret });
    expect(JSON.stringify(toPublicView(state))).not.toContain(secret);
    expect(toPrivateView(state, actor).selection?.keyboard?.text).toBe(secret);
    expect(toPrivateView(state, otherOf(state, actor)).selection).toBeNull();

    state = apply(state, {
      type: 'submitKeyboard',
      actorId: actor,
      instanceId: card(state, actor, 'keyboard'),
      text: 'Herkese sonra acilacak yorum.',
    });
    const locked = state.submissions[actor]?.commentIds[0];
    expect(locked).toBeUndefined();
    expect(JSON.stringify(toPublicView(state))).not.toContain('Herkese sonra');
    expect(state.submissions[actor]?.keyboardText).toContain('Herkese');
  });

  it('returns a locked comment to its owner and spends the note', () => {
    let state = startGame(3, 17);
    const commenter = actorOf(state);
    const comment = card(state, commenter, 'comment');
    state = apply(state, { type: 'playComment', actorId: commenter, instanceIds: [comment] });
    const actor = actorOf(state);
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'note'),
    });
    expect(toPublicView(state).legalTargetIds).toEqual([commenter]);
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: commenter });
    expect(state.submissions[commenter]).toBeUndefined();
    expect(state.hands[commenter]).toContain(comment);
    expect(state.retweetMemory).toBe('note');
  });
});

describe('deadlines, connection, and the table', () => {
  it('opens Son Yorum on one card and lets the first committed call or report win', () => {
    let state = startGame(3, 18);
    const actor = actorOf(state);
    const other = otherOf(state, actor);
    const keep = card(state, actor, 'comment');
    keepOnly(state, actor, keep);
    state = apply(state, { type: 'reconnect', actorId: actor, restore: true });
    expect(state.sonYorum[actor]?.status).toBe('grace');
    fail(state, { type: 'reportLast', actorId: other, targetId: actor }, 'NOT_REPORTABLE');
    const called = apply(state, { type: 'callLast', actorId: actor });
    fail(called, { type: 'reportLast', actorId: other, targetId: actor }, 'NOT_REPORTABLE');
    expect(called.hands[actor]).toHaveLength(1);

    const reportable = apply(state, { type: 'autoAct', actorId: actor, kind: 'sonYorum' });
    expect(reportable.sonYorum[actor]?.status).toBe('reportable');
    const afterCall = apply(cloneState(reportable), { type: 'callLast', actorId: actor });
    fail(afterCall, { type: 'reportLast', actorId: other, targetId: actor }, 'NOT_REPORTABLE');
    expect(afterCall.hands[actor]).toHaveLength(1);
    const afterReport = apply(cloneState(reportable), {
      type: 'reportLast',
      actorId: other,
      targetId: actor,
    });
    expect(afterReport.hands[actor]).toHaveLength(3);
    fail(afterReport, { type: 'callLast', actorId: actor }, 'CANNOT_CALL_LAST');
  });

  it('draws on a normal deadline, accepts an attack deadline, and does not pick a winner', () => {
    let state = startGame(2, 19);
    const actor = actorOf(state);
    const before = state.hands[actor]?.length ?? 0;
    state = apply(state, { type: 'autoAct', actorId: actor, kind: 'turn' });
    expect(state.hands[actor]?.length).toBe(before + 1);
    expect(state.turnPlayerId).not.toBe(actor);

    const attacker = actorOf(state);
    const target = otherOf(state, attacker);
    state = apply(state, {
      type: 'playSpecial',
      actorId: attacker,
      instanceId: give(state, attacker, 'attack_two'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: attacker, targetId: target });
    state = apply(state, { type: 'autoAct', actorId: target, kind: 'attack' });
    expect(state.pendingAttack).toBeNull();
    expect(state.retweetMemory).toBe('attack_two');

    let judging = startGame(2, 20);
    let guard = 0;
    while (judging.phase === 'TURN' && guard < 30) {
      const command = legalStep(judging);
      if (command === null) break;
      judging = apply(judging, command);
      guard += 1;
    }
    expect(judging.phase).toBe('EVALUATION');
    fail(
      judging,
      { type: 'autoAct', actorId: judging.ownerId, kind: 'evaluation' },
      'NOTHING_TO_DO',
    );
    expect(judging.phase).toBe('EVALUATION');
  });

  it('skips a lapsed turn without a draw and shifts clocks across a pause', () => {
    let state = startGame(3, 21);
    const actor = actorOf(state);
    const size = state.hands[actor]?.length ?? 0;
    state.turnStartedAt = 100;
    state = apply(state, { type: 'connectionLapsed', actorId: actor });
    expect(state.hands[actor]?.length).toBe(size);
    expect(state.turnPlayerId).not.toBe(actor);
    expect(state.excused).toContain(actor);
    state = apply(state, { type: 'reconnect', actorId: actor, restore: true });
    expect(state.excused).not.toContain(actor);

    const paused = startGame(2, 22);
    paused.turnStartedAt = 100;
    shiftClocks(paused, 5000);
    expect(paused.turnStartedAt).toBe(5100);
  });

  it('skips a blocked player and a player who already submitted', () => {
    let state = startGame(3, 23);
    const actor = actorOf(state);
    const blocked = nextSeat(state, actor);
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'block'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: blocked });
    expect(state.turnPlayerId).not.toBe(blocked);
    expect(state.blocks).not.toContain(blocked);

    let passing = startGame(3, 24);
    const first = actorOf(passing);
    passing = apply(passing, {
      type: 'playComment',
      actorId: first,
      instanceIds: [card(passing, first, 'comment')],
    });
    const second = actorOf(passing);
    passing = apply(passing, { type: 'drawCard', actorId: second });
    passing = apply(passing, { type: 'keepDrawn', actorId: second });
    const third = actorOf(passing);
    expect(third).not.toBe(first);
    passing = apply(passing, { type: 'drawCard', actorId: third });
    passing = apply(passing, { type: 'keepDrawn', actorId: third });
    expect(passing.turnPlayerId).toBe(second);
    expect(passing.submissions[first]).toBeDefined();
  });

  it('deals a late joiner five comments and one special on the next tweet', () => {
    let state = startGame(2, 25);
    state = apply(state, { type: 'approveJoin', actorId: 'p1', playerId: 'p9', nickname: 'Geç' });
    expect(state.players.p9).toBeUndefined();
    let guard = 0;
    while (state.phase === 'TURN' && guard < 40) {
      const command = legalStep(state);
      if (command === null) break;
      state = apply(state, command);
      guard += 1;
    }
    expect(state.phase).toBe('EVALUATION');
    const commentInstanceId = Object.values(state.submissions).flatMap((submission) => [
      ...submission.commentIds,
      ...submission.supportIds,
    ])[0];
    if (commentInstanceId === undefined) throw new Error('no winner');
    state = apply(state, { type: 'chooseWinner', actorId: 'p1', commentInstanceId });
    const hand = state.hands.p9 ?? [];
    expect(hand).toHaveLength(6);
    expect(hand.filter((id) => state.cards[id]?.kind === 'comment')).toHaveLength(5);
    expect(hand.filter((id) => state.cards[id]?.kind === 'special')).toHaveLength(1);
    expect(state.verified).not.toContain('p9');
    expect(state.shadowBanned).not.toContain('p9');
    expect(state.blocks).not.toContain('p9');
  });

  it('returns the turn to the same player when two competitors reverse direction', () => {
    let state = startGame(2, 26);
    const actor = actorOf(state);
    const before = state.direction;
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: give(state, actor, 'reverse'),
    });
    expect(state.direction).toBe(before === 1 ? -1 : 1);
    expect(state.turnPlayerId).toBe(actor);
  });

  it('gives 2, 3, and 16 players unique cards and a five-plus-one hand', () => {
    for (const count of [2, 3, 16]) {
      const state = startGame(count, 40 + count);
      expect(state.seatOrder).toHaveLength(count);
      const owned: string[] = [];
      for (const id of state.seatOrder) {
        const hand = state.hands[id] ?? [];
        expect(hand).toHaveLength(6);
        expect(hand.filter((cardId) => state.cards[cardId]?.kind === 'comment')).toHaveLength(5);
        expect(hand.filter((cardId) => state.cards[cardId]?.kind === 'special')).toHaveLength(1);
        owned.push(...hand);
      }
      expect(new Set(owned).size).toBe(owned.length);
      const viral = Object.values(state.cards).filter((card) => card.effectId === 'attack_four');
      expect(viral.length).toBeLessThanOrEqual(2);
      const version = state.version;
      const rejected = reduce(state, { type: 'drawCard', actorId: 'missing' }, { now: 1 });
      expect(rejected.ok).toBe(false);
      expect(state.version).toBe(version);
    }
  });
});
