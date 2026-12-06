import type { GameEvent } from './events.js';
import type { CommandContext, GameState, Phase } from './types.js';

export function setPhase(
  state: GameState,
  phase: Phase,
  context: CommandContext,
  events: GameEvent[],
): void {
  state.phase = phase;
  state.phaseSeq += 1;
  state.phaseStartedAt = context.now;
  events.push({ type: 'phaseChanged', phase });
}

export function removeFromHand(state: GameState, playerId: string, instanceIds: string[]): void {
  const hand = state.hands[playerId];
  if (hand === undefined) return;
  state.hands[playerId] = hand.filter((id) => !instanceIds.includes(id));
}
