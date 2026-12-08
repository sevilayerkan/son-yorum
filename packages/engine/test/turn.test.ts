import { describe, expect, it } from 'vitest';
import { reduce, toPrivateView, toPublicView } from '../src/index.js';
import { apply, card, fail, give, startGame } from './helpers.js';

describe('turn game', () => {
  it('deals a random first player and keeps the direction', () => {
    const starters = new Set(
      Array.from({ length: 12 }, (_, seed) => startGame(4, seed).turnPlayerId),
    );
    expect(starters.size).toBeGreaterThan(1);
    const state = startGame(3, 2);
    expect(state.phase).toBe('TURN');
    expect(state.direction).toBe(1);
    expect(state.hands.p1).toHaveLength(6);
    expect(toPublicView(state).revealedEntries).toEqual([]);
  });

  it('hides a locked comment until every owed comment is in', () => {
    let state = startGame(3, 4);
    const actor = state.turnPlayerId ?? 'p1';
    state = apply(state, {
      type: 'playComment',
      actorId: actor,
      instanceIds: [card(state, actor, 'comment')],
    });
    expect(toPublicView(state).revealedEntries).toEqual([]);
    expect(toPublicView(state).players.find((player) => player.id === actor)?.selectionStatus).toBe(
      'locked',
    );
    expect(toPrivateView(state, actor).submission?.commentContentIds).toHaveLength(1);
    expect(toPrivateView(state, 'p1').hand).toBeDefined();
    const other = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    const hidden = state.submissions[actor]?.commentIds[0] ?? '';
    expect(JSON.stringify(toPublicView(state))).not.toContain(hidden);
    expect(toPrivateView(state, other).submission).toBeNull();
    while (state.phase === 'TURN') {
      const current = state.turnPlayerId;
      if (current === null) break;
      state = apply(state, {
        type: 'playComment',
        actorId: current,
        instanceIds: [card(state, current, 'comment')],
      });
    }
    expect(state.phase).toBe('EVALUATION');
    expect(toPublicView(state).revealedEntries).toHaveLength(3);
    const winner = toPublicView(state).revealedEntries[0];
    if (winner === undefined) throw new Error('no entry');
    const before = state.hands[winner.playerId]?.length ?? 0;
    const loserId = state.seatOrder.find((id) => id !== winner.playerId) ?? 'p2';
    const loserBefore = state.hands[loserId]?.length ?? 0;
    state = apply(state, {
      type: 'chooseWinner',
      actorId: 'p1',
      commentInstanceId: winner.cards[0]?.instanceId ?? '',
    });
    expect(state.phase).toBe('TURN');
    expect(state.round).toBe(2);
    expect(state.hands[winner.playerId]?.length).toBe(before);
    expect(state.hands[loserId]?.length).toBe(loserBefore + 1);
    expect(state.turnPlayerId).toBe(winner.playerId);
  });

  it('draws, then plays only that card or keeps it', () => {
    let state = startGame(3, 3);
    const actor = state.turnPlayerId ?? 'p1';
    const old = card(state, actor, 'comment');
    state = apply(state, { type: 'drawCard', actorId: actor });
    const drawn = state.drawDecision?.instanceId ?? '';
    fail(
      state,
      { type: 'playComment', actorId: actor, instanceIds: [old] },
      'DRAW_DECISION_PENDING',
    );
    const kept = apply(state, { type: 'keepDrawn', actorId: actor });
    expect(kept.turnPlayerId).not.toBe(actor);
    expect(kept.hands[actor]).toContain(drawn);

    let again = startGame(3, 3);
    const player = again.turnPlayerId ?? 'p1';
    const top = again.drawPile.findIndex((id) => again.cards[id]?.kind === 'comment');
    const lifted = again.drawPile.splice(top, 1)[0];
    if (lifted !== undefined) again.drawPile.push(lifted);
    again = apply(again, { type: 'drawCard', actorId: player });
    expect(again.cards[again.drawDecision?.instanceId ?? '']?.kind).toBe('comment');
    const played = apply(again, { type: 'playDrawn', actorId: player });
    expect(played.submissions[player]?.commentIds).toHaveLength(1);
  });

  it('stacks an attack, lets a shield cancel it, and commits memory only on accept', () => {
    let state = startGame(3, 5);
    const actor = state.turnPlayerId ?? 'p1';
    const target = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    give(state, actor, 'attack_two');
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'attack_two'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: target });
    expect(state.pendingAttack?.total).toBe(2);
    expect(state.retweetMemory).toBeNull();
    give(state, target, 'shield');
    state = apply(state, {
      type: 'respondAttack',
      actorId: target,
      action: 'shield',
      instanceId: card(state, target, 'shield'),
    });
    expect(state.pendingAttack).toBeNull();
    expect(state.retweetMemory).toBeNull();

    const next = state.turnPlayerId ?? actor;
    const victim = state.seatOrder.find((id) => id !== next) ?? target;
    give(state, next, 'attack_four');
    state = apply(state, {
      type: 'playSpecial',
      actorId: next,
      instanceId: card(state, next, 'attack_four'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: next, targetId: victim });
    const before = state.hands[victim]?.length ?? 0;
    state = apply(state, { type: 'respondAttack', actorId: victim, action: 'accept' });
    expect(state.retweetMemory).toBe('attack_four');
    expect(state.hands[victim]?.length).toBe(before + 4);
  });

  it('lets Retweet copy Viral oldu and refuses a copy of nothing', () => {
    let state = startGame(3, 6);
    state.retweetMemory = 'attack_four';
    const actor = state.turnPlayerId ?? 'p1';
    const target = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    give(state, actor, 'retweet');
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'retweet'),
    });
    expect(state.choice?.effect).toBe('attack_four');
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: target });
    expect(state.pendingAttack?.latestAttack).toBe('attack_four');
    expect(state.retweetMemory).toBe('attack_four');
    const idle = startGame(3, 6);
    const player = idle.turnPlayerId ?? 'p1';
    give(idle, player, 'retweet');
    fail(
      idle,
      { type: 'playSpecial', actorId: player, instanceId: card(idle, player, 'retweet') },
      'NOTHING_TO_COPY',
    );
  });

  it('skips the other player when two competitors reverse', () => {
    let state = startGame(2, 7);
    const actor = state.turnPlayerId ?? 'p1';
    give(state, actor, 'reverse');
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'reverse'),
    });
    expect(state.direction).toBe(-1);
    expect(state.turnPlayerId).toBe(actor);
  });

  it('opens Son Yorum on a one-card hand and rejects an early report', () => {
    let state = startGame(3, 8);
    const actor = state.turnPlayerId ?? 'p1';
    const hand = state.hands[actor] ?? [];
    const keep = hand[0];
    if (keep === undefined) throw new Error('empty');
    state.discardPile.push(...hand.slice(1));
    state.hands[actor] = [keep];
    state = apply(state, { type: 'reconnect', actorId: actor, restore: false });
    expect(state.sonYorum[actor]?.status).toBe('grace');
    const reporter = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    const size = state.hands[actor]?.length ?? 0;
    fail(state, { type: 'reportLast', actorId: reporter, targetId: actor }, 'NOT_REPORTABLE');
    expect(state.hands[actor]?.length).toBe(size);
    state = apply(state, { type: 'autoAct', actorId: actor, kind: 'sonYorum' });
    expect(state.sonYorum[actor]?.status).toBe('reportable');
    state = apply(state, { type: 'callLast', actorId: actor });
    fail(state, { type: 'reportLast', actorId: reporter, targetId: actor }, 'NOT_REPORTABLE');
    expect(state.hands[actor]?.length).toBe(1);
  });

  it('finishes on the last card and skips an impossible DM transfer', () => {
    let state = startGame(3, 9);
    const actor = state.turnPlayerId ?? 'p1';
    const target = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    const dm = give(state, actor, 'dm');
    const hand = state.hands[actor] ?? [];
    state.discardPile.push(...hand.filter((id) => id !== dm));
    state.hands[actor] = [dm];
    const targetSize = state.hands[target]?.length ?? 0;
    state = apply(state, { type: 'playSpecial', actorId: actor, instanceId: dm });
    expect(state.players[actor]?.status).toBe('finished');
    expect(state.players[actor]?.rank).toBe(1);
    expect(state.hands[target]?.length).toBe(targetSize);
    expect(state.phase).toBe('TURN');
  });

  it('requires two comments for Flood and 280 graphemes for keyboard text', () => {
    let state = startGame(2, 10);
    const actor = state.turnPlayerId ?? 'p1';
    give(state, actor, 'flood');
    const comments = (state.hands[actor] ?? []).filter((id) => state.cards[id]?.kind === 'comment');
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'flood'),
    });
    fail(
      state,
      { type: 'confirmChoice', actorId: actor, cardIds: comments.slice(0, 1) },
      'INVALID_SELECTION',
    );
    state = apply(state, { type: 'confirmChoice', actorId: actor, cardIds: comments.slice(0, 2) });
    expect(state.submissions[actor]?.flood).toBe(true);
    expect(state.submissions[actor]?.commentIds).toHaveLength(2);

    let typing = startGame(2, 11);
    const writer = typing.turnPlayerId ?? 'p1';
    give(typing, writer, 'keyboard');
    const text = 'ş'.repeat(281);
    fail(
      typing,
      {
        type: 'submitKeyboard',
        actorId: writer,
        instanceId: card(typing, writer, 'keyboard'),
        text,
      },
      'INVALID_TEXT',
    );
    typing = apply(typing, {
      type: 'submitKeyboard',
      actorId: writer,
      instanceId: card(typing, writer, 'keyboard'),
      text: 'ş'.repeat(280),
    });
    expect(typing.submissions[writer]?.keyboardText).toHaveLength(280);
  });

  it('returns locked comments when the agenda changes and when a note lands', () => {
    let state = startGame(3, 12);
    const first = state.turnPlayerId ?? 'p1';
    state = apply(state, {
      type: 'playComment',
      actorId: first,
      instanceIds: [card(state, first, 'comment')],
    });
    const second = state.turnPlayerId ?? 'p2';
    give(state, second, 'trend');
    const locked = state.submissions[first]?.commentIds[0];
    state = apply(state, {
      type: 'playSpecial',
      actorId: second,
      instanceId: card(state, second, 'trend'),
    });
    expect(state.submissions[first]).toBeUndefined();
    expect(state.hands[first]).toContain(locked);
    expect(state.round).toBe(2);

    const actor = state.turnPlayerId ?? first;
    state = apply(state, {
      type: 'playComment',
      actorId: actor,
      instanceIds: [card(state, actor, 'comment')],
    });
    const noter = state.turnPlayerId ?? second;
    give(state, noter, 'note');
    state = apply(state, {
      type: 'playSpecial',
      actorId: noter,
      instanceId: card(state, noter, 'note'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: noter, targetId: actor });
    expect(state.submissions[actor]).toBeUndefined();
    expect(
      toPublicView(state).players.find((player) => player.id === actor)?.selectionStatus,
    ).not.toBe('locked');
  });

  it('consumes Engelle on the next normal turn', () => {
    let state = startGame(3, 13);
    const actor = state.turnPlayerId ?? 'p1';
    const seats = state.seatOrder;
    const index = seats.indexOf(actor);
    const next = seats[(index + 1) % seats.length] ?? 'p2';
    give(state, actor, 'block');
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'block'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: actor, targetId: next });
    expect(state.turnPlayerId).not.toBe(next);
    expect(state.blocks).not.toContain(next);
  });

  it('mints a card when both piles are empty and keeps the viral cap', () => {
    let state = startGame(2, 14);
    const drop = new Set([...state.drawPile, ...state.discardPile]);
    const cards: typeof state.cards = {};
    for (const [id, card] of Object.entries(state.cards)) {
      if (!drop.has(id)) cards[id] = card;
    }
    state.cards = cards;
    state.drawPile = [];
    state.discardPile = [];
    const actor = state.turnPlayerId ?? 'p1';
    const before = Object.keys(state.cards).length;
    state = apply(state, { type: 'drawCard', actorId: actor });
    expect(Object.keys(state.cards).length).toBe(before + 1);
    const viral = Object.values(state.cards).filter((card) => card.effectId === 'attack_four');
    expect(viral.length).toBeLessThanOrEqual(2);
  });

  it('rejects a disconnected target', () => {
    const state = startGame(3, 15);
    const actor = state.turnPlayerId ?? 'p1';
    const target = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    give(state, actor, 'block');
    const opened = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'block'),
    });
    const result = reduce(
      opened,
      { type: 'confirmChoice', actorId: actor, targetId: target },
      { now: 1, connectedIds: new Set([actor]) },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_TARGET');
  });

  it('resolves edit, protection, shadow, unfollow, hack, DM and pin', () => {
    let state = startGame(3, 21);
    const actor = state.turnPlayerId ?? 'p1';
    const other = state.seatOrder.find((id) => id !== actor) ?? 'p2';
    give(state, actor, 'verified');
    state = apply(state, {
      type: 'playSpecial',
      actorId: actor,
      instanceId: card(state, actor, 'verified'),
    });
    expect(state.verified).toContain(actor);

    const editor = state.turnPlayerId ?? other;
    give(state, editor, 'edit');
    const extra =
      (state.hands[editor] ?? []).find((id) => id !== card(state, editor, 'edit')) ?? '';
    const before = state.hands[editor]?.length ?? 0;
    state = apply(state, {
      type: 'playSpecial',
      actorId: editor,
      instanceId: card(state, editor, 'edit'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: editor, cardIds: [extra] });
    expect(state.hands[editor]?.length).toBe(before - 1);

    const giver = state.turnPlayerId ?? actor;
    const gift = card(state, giver, 'comment');
    const receiver = state.seatOrder.find((id) => id !== giver) ?? other;
    const receiverBefore = state.hands[receiver]?.length ?? 0;
    give(state, giver, 'unfollow');
    state = apply(state, {
      type: 'playSpecial',
      actorId: giver,
      instanceId: card(state, giver, 'unfollow'),
    });
    state = apply(state, {
      type: 'confirmChoice',
      actorId: giver,
      targetId: receiver,
      cardIds: [gift],
    });
    expect(state.hands[receiver]?.length).toBe(receiverBefore + 1);

    const hacker = state.turnPlayerId ?? actor;
    const hackTarget = state.seatOrder.find((id) => id !== hacker) ?? other;
    const hackerHand = [...(state.hands[hacker] ?? [])];
    const targetHand = [...(state.hands[hackTarget] ?? [])];
    give(state, hacker, 'hacked');
    const hackId = card(state, hacker, 'hacked');
    state = apply(state, { type: 'playSpecial', actorId: hacker, instanceId: hackId });
    state = apply(state, { type: 'confirmChoice', actorId: hacker, targetId: hackTarget });
    expect(state.hands[hacker]).toEqual(targetHand);
    expect(state.hands[hackTarget]).toEqual(hackerHand.filter((id) => id !== hackId));

    const dmPlayer = state.turnPlayerId ?? actor;
    const dmTarget =
      state.seatOrder.find((id) => id !== dmPlayer && !state.verified.includes(id)) ?? other;
    const dmBefore = state.hands[dmPlayer]?.length ?? 0;
    const dmTargetBefore = state.hands[dmTarget]?.length ?? 0;
    give(state, dmPlayer, 'dm');
    state = apply(state, {
      type: 'playSpecial',
      actorId: dmPlayer,
      instanceId: card(state, dmPlayer, 'dm'),
    });
    state = apply(state, { type: 'confirmChoice', actorId: dmPlayer, targetId: dmTarget });
    expect(state.hands[dmPlayer]?.length).toBe(dmBefore);
    expect(state.hands[dmTarget]?.length).toBe(dmTargetBefore);

    give(state, dmTarget, 'block');
    const blocked = apply(state, {
      type: 'playSpecial',
      actorId: dmTarget,
      instanceId: card(state, dmTarget, 'block'),
    });
    const protectedId = state.verified[0] ?? actor;
    fail(
      blocked,
      { type: 'confirmChoice', actorId: dmTarget, targetId: protectedId },
      'TARGET_PROTECTED',
    );

    let pinned = startGame(2, 22);
    const pinner = pinned.turnPlayerId ?? 'p1';
    give(pinned, pinner, 'pin');
    const commentId = card(pinned, pinner, 'comment');
    pinned = apply(pinned, {
      type: 'playComment',
      actorId: pinner,
      instanceIds: [commentId],
      pinId: card(pinned, pinner, 'pin'),
    });
    const second = pinned.turnPlayerId ?? 'p2';
    pinned = apply(pinned, {
      type: 'playComment',
      actorId: second,
      instanceIds: [card(pinned, second, 'comment')],
    });
    expect(pinned.phase).toBe('EVALUATION');
    pinned = apply(pinned, { type: 'chooseWinner', actorId: 'p1', commentInstanceId: commentId });
    expect(pinned.phase).toBe('PIN_BONUS');
    const discard = pinned.hands[pinner]?.[0];
    if (discard === undefined) throw new Error('no bonus card');
    pinned = apply(pinned, { type: 'pinDiscard', actorId: pinner, instanceId: discard });
    expect(pinned.phase).toBe('TURN');
    expect(pinned.hands[pinner]).not.toContain(discard);

    let banned = startGame(2, 23);
    const source = banned.turnPlayerId ?? 'p1';
    const bannedTarget = banned.seatOrder.find((id) => id !== source) ?? 'p2';
    give(banned, source, 'shadow');
    banned = apply(banned, {
      type: 'playSpecial',
      actorId: source,
      instanceId: card(banned, source, 'shadow'),
    });
    banned = apply(banned, { type: 'confirmChoice', actorId: source, targetId: bannedTarget });
    expect(banned.shadowBanned).toContain(bannedTarget);
    if (banned.turnPlayerId === bannedTarget) {
      give(banned, bannedTarget, 'block');
      fail(
        banned,
        {
          type: 'playSpecial',
          actorId: bannedTarget,
          instanceId: card(banned, bannedTarget, 'block'),
        },
        'SHADOW_BANNED',
      );
    }
  });
});
