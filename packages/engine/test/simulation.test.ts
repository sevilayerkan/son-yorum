import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index.js';
import { apply, legalStep, startGame } from './helpers.js';

function assertTable(state: GameState): void {
  expect(new Set(state.rankings).size).toBe(state.rankings.length);
  for (const id of state.rankings) {
    const status = state.players[id]?.status;
    expect(status === 'finished' || status === 'left').toBe(true);
  }
  if (state.turnPlayerId !== null) {
    expect(state.seatOrder).toContain(state.turnPlayerId);
    expect(state.players[state.turnPlayerId]?.status).toBe('active');
    return;
  }
  if (state.phase === 'TURN') {
    expect(
      state.pendingAttack ?? state.choice ?? state.keyboard ?? state.drawDecision,
    ).not.toBeNull();
  }
}

function play(players: number, steps: number, seed: number): GameState {
  let state = startGame(players, seed);
  assertTable(state);
  for (let index = 0; index < steps && state.phase !== 'FINISHED'; index += 1) {
    const command = legalStep(state);
    if (command === null) {
      throw new Error(`stuck at ${state.phase} with turn ${state.turnPlayerId ?? 'none'}`);
    }
    state = apply(state, command);
    assertTable(state);
  }
  return state;
}

describe('deterministic tables', () => {
  it('keeps a 2-player game moving through a tweet change', () => {
    const state = play(2, 16, 1);
    expect(state.round).toBeGreaterThan(1);
  });

  it('keeps a 3-player game moving through a tweet change', () => {
    const state = play(3, 24, 2);
    expect(state.round).toBeGreaterThan(1);
  });

  it('deals and advances a 16-player table without a deadlock', () => {
    const state = play(16, 20, 3);
    expect(state.phase).toBe('TURN');
    expect(state.seatOrder).toHaveLength(16);
  });
});
