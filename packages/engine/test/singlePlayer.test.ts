import { describe, expect, it } from 'vitest';
import { checkInvariants, createGame, reduce, type GameState } from '../src/index.js';
import { apply, card, fullCatalog, give, startGame } from './helpers.js';

function solo(seed = 1): GameState {
  const result = createGame(
    {
      players: [
        { id: 'p1', nickname: 'Ada' },
        { id: 'p2', nickname: 'Bora' },
        { id: 'p3', nickname: 'Cem' },
        { id: 'p4', nickname: 'Deniz' },
      ],
      ownerId: 'p1',
      humanId: 'p1',
      matchMode: 'single',
      catalog: fullCatalog(),
      seed,
    },
    { now: 0 },
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

function resize(state: GameState, playerId: string, count: number): void {
  const hand = state.hands[playerId] ?? [];
  state.hands[playerId] = hand.slice(0, count);
  state.discardPile.push(...hand.slice(count));
}

function onlyCard(state: GameState, playerId: string, instanceId: string): void {
  const hand = state.hands[playerId] ?? [];
  for (const id of hand) {
    if (id !== instanceId) state.discardPile.push(id);
  }
  state.hands[playerId] = [instanceId];
}

describe('single-player finish', () => {
  it('ends when the human empties their hand and ranks bots by cards', () => {
    const state = solo();
    const comment = card(state, 'p1', 'comment');
    onlyCard(state, 'p1', comment);
    resize(state, 'p2', 2);
    resize(state, 'p3', 2);
    resize(state, 'p4', 5);
    state.turnPlayerId = 'p1';
    const next = apply(state, { type: 'playComment', actorId: 'p1', instanceIds: [comment] });
    expect(next.phase).toBe('FINISHED');
    expect(next.players.p1?.rank).toBe(1);
    expect(next.players.p1?.placement).toBe('finish');
    expect(next.players.p2?.rank).toBe(2);
    expect(next.players.p3?.rank).toBe(2);
    expect(next.players.p2?.placement).toBe('cards');
    expect(next.players.p3?.placement).toBe('cards');
    expect(next.players.p4?.rank).toBe(4);
    expect(next.players.p4?.placement).toBe('cards');
    expect(next.pendingAttack).toBeNull();
    expect(next.hands.p2?.length).toBe(2);
    expect(next.hands.p4?.length).toBe(5);
    expect(checkInvariants(next)).toEqual([]);
  });

  it('keeps a bot finish in place when the human finishes later', () => {
    const state = solo();
    const botCard = card(state, 'p2', 'comment');
    onlyCard(state, 'p2', botCard);
    state.turnPlayerId = 'p2';
    const afterBot = apply(state, {
      type: 'playComment',
      actorId: 'p2',
      instanceIds: [botCard],
    });
    expect(afterBot.phase).toBe('TURN');
    expect(afterBot.players.p2?.rank).toBe(1);
    expect(afterBot.players.p2?.placement).toBe('finish');
    const humanCard = card(afterBot, 'p1', 'comment');
    onlyCard(afterBot, 'p1', humanCard);
    afterBot.turnPlayerId = 'p1';
    const done = apply(afterBot, {
      type: 'playComment',
      actorId: 'p1',
      instanceIds: [humanCard],
    });
    expect(done.phase).toBe('FINISHED');
    expect(done.players.p1?.rank).toBe(2);
    expect(done.players.p1?.placement).toBe('finish');
    expect(done.players.p3?.placement).toBe('cards');
    expect(done.players.p2?.placement).toBe('finish');
  });

  it('does not end a multiplayer match when one player empties their hand', () => {
    const state = startGame(3, 2);
    const comment = card(state, 'p1', 'comment');
    onlyCard(state, 'p1', comment);
    state.turnPlayerId = 'p1';
    const next = apply(state, { type: 'playComment', actorId: 'p1', instanceIds: [comment] });
    expect(next.phase).not.toBe('FINISHED');
    expect(next.players.p1?.placement).toBe('finish');
    expect(next.players.p2?.rank).toBeNull();
  });

  it('ends when only one active player remains', () => {
    const state = solo();
    for (const id of ['p2', 'p3', 'p4']) {
      const commentId = card(state, id, 'comment');
      onlyCard(state, id, commentId);
      state.turnPlayerId = id;
      const next = apply(state, { type: 'playComment', actorId: id, instanceIds: [commentId] });
      Object.assign(state, next);
    }
    expect(state.phase).toBe('FINISHED');
    expect(state.players.p1?.status).toBe('finished');
    expect(state.players.p1?.placement).toBe('finish');
    expect((state.hands.p1?.length ?? 0) > 0).toBe(true);
  });

  it('cancels a pending attack when the human finishes on the attack card', () => {
    const state = solo();
    const attack = give(state, 'p1', 'attack_two');
    onlyCard(state, 'p1', attack);
    state.turnPlayerId = 'p1';
    const before = state.hands.p2?.length ?? 0;
    const opened = apply(state, { type: 'playSpecial', actorId: 'p1', instanceId: attack });
    const finished = apply(opened, {
      type: 'confirmChoice',
      actorId: 'p1',
      targetId: 'p2',
    });
    expect(finished.phase).toBe('FINISHED');
    expect(finished.pendingAttack).toBeNull();
    expect(finished.hands.p2?.length).toBe(before);
    const result = reduce(finished, { type: 'drawCard', actorId: 'p2' }, { now: 5 });
    expect(result.ok).toBe(false);
  });
});
