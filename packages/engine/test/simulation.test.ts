import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  reduce,
  toPrivateView,
  toPublicView,
  type GameCommand,
  type GameState,
} from '../src/index.js';
import { randomInt } from '../src/rng.js';
import { buildCatalog, ctx, startGame } from './helpers.js';

/** Picks a random command among those the engine currently allows for any player. */
function randomCommand(state: GameState, picker: { rngState: number }): GameCommand | null {
  const options: GameCommand[] = [];
  for (const playerId of state.seatOrder) {
    const view = toPrivateView(state, playerId);
    for (const action of view.allowedActions) {
      if (action === 'selectComment') {
        for (const card of view.hand) {
          if (card.kind === 'comment') {
            options.push({ type: action, actorId: playerId, instanceIds: [card.instanceId] });
          }
        }
      } else if (action === 'chooseWinner') {
        for (const winnerId of Object.keys(state.table)) {
          options.push({ type: action, actorId: playerId, winnerId });
        }
      } else {
        options.push({ type: action, actorId: playerId });
      }
    }
  }
  if (options.length === 0) return null;
  return options[randomInt(picker, options.length)] ?? null;
}

describe('random play simulation', () => {
  it.each(Array.from({ length: 25 }, (_, i) => i + 1))(
    'keeps every invariant through random valid play (seed %i)',
    (seed) => {
      const picker = { rngState: seed * 7919 };
      const playerCount = 2 + randomInt(picker, 15);
      let state = startGame(playerCount, {
        seed,
        catalog: buildCatalog({ comments: 240, specials: 66, tweets: 100 }),
      });
      for (let step = 0; step < 400 && state.phase !== 'FINISHED'; step++) {
        const command = randomCommand(state, picker);
        expect(command, `stuck in ${state.phase}`).not.toBeNull();
        if (command === null) break;
        const result = reduce(state, command, ctx);
        expect(result.ok, JSON.stringify(command)).toBe(true);
        if (!result.ok) break;
        expect(checkInvariants(result.state)).toEqual([]);
        expect(result.state.version).toBe(state.version + 1);
        for (const hand of Object.values(result.state.hands)) {
          expect(hand.length).toBeGreaterThanOrEqual(0);
        }
        if (result.state.phase !== 'DISCUSSION') {
          expect(toPublicView(result.state).revealedEntries).toEqual([]);
        }
        state = result.state;
      }
    },
  );
});
