import { describe, expect, it } from 'vitest';
import { freezeTurn, thawTurn } from '../src/flow.js';
import {
  awaitedActions,
  cloneState,
  deadlineDuration,
  DRAW_DECISION_MS,
  MAX_TURN_MS,
  type GameState,
} from '../src/index.js';
import { apply, fail, startGame } from './helpers.js';

function actorOf(state: GameState): string {
  if (state.turnPlayerId === null) throw new Error('no turn');
  return state.turnPlayerId;
}

function turnClock(state: GameState) {
  return awaitedActions(state).find((action) => action.kind === 'turn');
}

describe('normal turn cap', () => {
  it('caps a turn at two minutes when the normal timer is unset', () => {
    const state = startGame(3, 5);
    expect(state.settings.timers.normalTurnMs).toBeNull();
    expect(MAX_TURN_MS).toBe(120_000);
    expect(deadlineDuration(state, 'turn')).toBe(MAX_TURN_MS);
    expect(turnClock(state)).toMatchObject({ playerId: actorOf(state), durationMs: MAX_TURN_MS });
  });

  it('keeps a lobby normal timer as set', () => {
    const state = cloneState(startGame(3, 5));
    state.settings.timers.normalTurnMs = 30_000;
    expect(turnClock(state)?.durationMs).toBe(30_000);
  });

  it('leaves the other unset clocks unlimited', () => {
    const state = startGame(3, 5);
    expect(deadlineDuration(state, 'attack')).toBeNull();
    expect(deadlineDuration(state, 'evaluation')).toBeNull();
    expect(deadlineDuration(state, 'vote')).toBeNull();
  });

  it('gives the 10-second decision after a voluntary draw, as a timed turn does', () => {
    let state = startGame(3, 5);
    const actor = actorOf(state);
    state = apply(state, { type: 'drawCard', actorId: actor });
    expect(awaitedActions(state).find((action) => action.kind === 'drawDecision')).toMatchObject({
      playerId: actor,
      durationMs: DRAW_DECISION_MS,
    });
    expect(turnClock(state)).toBeUndefined();
  });

  it('auto-draws and passes the turn on expiry, once only', () => {
    let state = startGame(3, 5);
    const actor = actorOf(state);
    const before = state.hands[actor]?.length ?? 0;
    state = apply(state, { type: 'autoAct', actorId: actor, kind: 'turn' }, MAX_TURN_MS);
    expect(state.hands[actor]).toHaveLength(before + 1);
    expect(state.turnPlayerId).not.toBe(actor);
    fail(state, { type: 'autoAct', actorId: actor, kind: 'turn' }, 'NOTHING_TO_DO');
  });

  it('freezes and resumes the capped turn without granting extra time', () => {
    const state = cloneState(startGame(3, 5));
    state.turnStartedAt = 0;
    freezeTurn(state, 30_000);
    expect(state.turnFrozenMs).toBe(MAX_TURN_MS - 30_000);
    thawTurn(state, 50_000);
    expect(state.turnFrozenMs).toBeNull();
    expect(state.turnStartedAt).toBe(20_000);
    expect(turnClock(state)).toMatchObject({ startedAt: 20_000, durationMs: MAX_TURN_MS });
  });
});
