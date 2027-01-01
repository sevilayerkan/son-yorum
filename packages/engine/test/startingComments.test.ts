import { describe, expect, it } from 'vitest';
import { checkInvariants, createGame, type GameState } from '../src/index.js';
import { apply, fullCatalog, legalStep } from './helpers.js';

function deal(startingComments: number | undefined, players = 2) {
  const catalog = fullCatalog();
  catalog.comments = Array.from({ length: 240 }, (_, index) => ({
    id: `comment-${String(index)}`,
    type: 'comment' as const,
    text: `Yorum ${String(index)}`,
    tags: [],
  }));
  return createGame(
    {
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${String(index + 1)}`,
        nickname: `Oyuncu ${String(index + 1)}`,
      })),
      ownerId: 'p1',
      catalog,
      seed: 25,
      ...(startingComments === undefined ? {} : { startingComments }),
    },
    { now: 0 },
  );
}

function started(startingComments: number | undefined, players = 2): GameState {
  const result = deal(startingComments, players);
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

function count(state: GameState, playerId: string, kind: 'comment' | 'special'): number {
  return (state.hands[playerId] ?? []).filter((id) => state.cards[id]?.kind === kind).length;
}

describe('starting comments', () => {
  it('deals the chosen comments and always one special, up to 16 players', () => {
    for (const [chosen, expected] of [
      [undefined, 5],
      [3, 3],
      [8, 8],
    ] as const) {
      const state = started(chosen, 16);
      for (const id of state.seatOrder) {
        expect(count(state, id, 'comment')).toBe(expected);
        expect(count(state, id, 'special')).toBe(1);
      }
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('refuses numbers outside 3 to 8', () => {
    for (const bad of [0, 2, 9, 4.5, Number.NaN]) {
      const result = deal(bad);
      expect(result.ok ? null : result.error.code).toBe('INVALID_SETTINGS');
    }
  });

  it.each([
    [3, 3],
    [8, 8],
    // A snapshot saved before the setting existed.
    [undefined, 5],
  ])('gives a late joiner the same hand (%s)', (chosen, expected) => {
    let state = started(chosen);
    if (chosen === undefined) delete state.settings.startingComments;
    state = apply(state, { type: 'approveJoin', actorId: 'p1', playerId: 'p9', nickname: 'Geç' });
    for (let guard = 0; state.phase === 'TURN' && guard < 60; guard += 1) {
      const command = legalStep(state);
      if (command === null) break;
      state = apply(state, command);
    }
    expect(state.phase).toBe('EVALUATION');
    const commentInstanceId = Object.values(state.submissions).flatMap((submission) => [
      ...submission.commentIds,
      ...submission.supportIds,
    ])[0];
    if (commentInstanceId === undefined) throw new Error('no winner');
    state = apply(state, { type: 'chooseWinner', actorId: 'p1', commentInstanceId });
    expect(count(state, 'p9', 'comment')).toBe(expected);
    expect(count(state, 'p9', 'special')).toBe(1);
  });
});
