import type { GameCommand } from './commands.js';
import { availableDrawCount, drawCards } from './deck.js';
import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import {
  completeSpecialTurn,
  resolveRound,
  revealIfSelectionComplete,
  startNextRound,
} from './round.js';
import type { CommandContext, GameState } from './types.js';

export type ReduceResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };

type CommandOf<T extends GameCommand['type']> = Extract<GameCommand, { type: T }>;

interface CommandSpec<C extends GameCommand> {
  /** Must not mutate state. */
  validate: (state: GameState, command: C) => EngineError | undefined;
  /** Runs only after `validate` passed, on a private copy of the state. */
  execute: (state: GameState, command: C, context: CommandContext, events: GameEvent[]) => void;
}

type CommandSpecs = { [T in GameCommand['type']]: CommandSpec<CommandOf<T>> };

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function requireActivePlayer(state: GameState, playerId: string): EngineError | undefined {
  if (!Object.hasOwn(state.players, playerId)) {
    return engineError('UNKNOWN_PLAYER', 'Unknown player');
  }
  if (state.players[playerId]?.status !== 'active') {
    return engineError('PLAYER_NOT_ACTIVE', 'Player is not active');
  }
  return undefined;
}

function requireOwner(state: GameState, playerId: string): EngineError | undefined {
  if (!Object.hasOwn(state.players, playerId)) {
    return engineError('UNKNOWN_PLAYER', 'Unknown player');
  }
  if (state.ownerId !== playerId)
    return engineError('NOT_OWNER', 'Only the room owner can do this');
  return undefined;
}

function requirePhase(state: GameState, phase: GameState['phase']): EngineError | undefined {
  if (state.phase !== phase) return engineError('INVALID_PHASE', `Expected phase ${phase}`);
  return undefined;
}

function requireOpenSelection(state: GameState, playerId: string): EngineError | undefined {
  const selection = state.selections[playerId];
  if (selection === undefined) return engineError('PLAYER_NOT_ACTIVE', 'Player is not selecting');
  if (selection.locked || selection.passed) {
    return engineError('SELECTION_LOCKED', 'Selection is already final');
  }
  return undefined;
}

function requireCurrentTurn(state: GameState, playerId: string): EngineError | undefined {
  if (state.specialTurn.currentPlayerId !== playerId) {
    return engineError('NOT_YOUR_TURN', 'It is not your turn');
  }
  return undefined;
}

function requireSelecting(state: GameState, playerId: string): EngineError | undefined {
  return (
    requireActivePlayer(state, playerId) ??
    requirePhase(state, 'COMMENT_SELECTION') ??
    requireOpenSelection(state, playerId)
  );
}

const specs: CommandSpecs = {
  passSpecial: {
    validate: (state, { actorId }) =>
      requireActivePlayer(state, actorId) ??
      requirePhase(state, 'SPECIAL_TURNS') ??
      requireCurrentTurn(state, actorId),
    execute: (state, { actorId }, context, events) => {
      events.push({ type: 'specialPassed', playerId: actorId });
      completeSpecialTurn(state, context, events);
    },
  },

  drawCard: {
    validate: (state, { actorId }) => {
      const error = requireActivePlayer(state, actorId);
      if (error) return error;
      if (state.phase === 'SPECIAL_TURNS') {
        const turnError = requireCurrentTurn(state, actorId);
        if (turnError) return turnError;
      } else if (state.phase === 'COMMENT_SELECTION') {
        const selectionError = requireOpenSelection(state, actorId);
        if (selectionError) return selectionError;
      } else {
        return engineError('INVALID_PHASE', 'Cannot draw in this phase');
      }
      if (state.voluntaryDrawUsedBy.includes(actorId)) {
        return engineError('DRAW_ALREADY_USED', 'Voluntary draw already used this round');
      }
      if (availableDrawCount(state) === 0) {
        return engineError('NO_CARDS_AVAILABLE', 'No cards left to draw');
      }
      return undefined;
    },
    execute: (state, { actorId }, _context, events) => {
      state.voluntaryDrawUsedBy.push(actorId);
      drawCards(state, actorId, 1, 'voluntary', events);
    },
  },

  selectComment: {
    validate: (state, { actorId, instanceIds }) => {
      const error = requireSelecting(state, actorId);
      if (error) return error;
      if (!Array.isArray(instanceIds) || instanceIds.length !== 1) {
        return engineError('INVALID_SELECTION', 'Select exactly one comment');
      }
      const hand = state.hands[actorId] ?? [];
      for (const instanceId of instanceIds) {
        if (typeof instanceId !== 'string' || !hand.includes(instanceId)) {
          return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
        }
        if (state.cards[instanceId]?.kind !== 'comment') {
          return engineError('INVALID_SELECTION', 'Only comment cards can be selected');
        }
      }
      return undefined;
    },
    execute: (state, { actorId, instanceIds }) => {
      const selection = state.selections[actorId];
      if (selection) selection.instanceIds = [...instanceIds];
    },
  },

  lockComment: {
    validate: (state, { actorId }) => {
      const error = requireSelecting(state, actorId);
      if (error) return error;
      if ((state.selections[actorId]?.instanceIds.length ?? 0) === 0) {
        return engineError('NO_SELECTION', 'Select a comment first');
      }
      return undefined;
    },
    execute: (state, { actorId }, context, events) => {
      const selection = state.selections[actorId];
      if (selection) selection.locked = true;
      events.push({ type: 'commentLocked', playerId: actorId });
      revealIfSelectionComplete(state, context, events);
    },
  },

  passComment: {
    validate: (state, { actorId }) => requireSelecting(state, actorId),
    execute: (state, { actorId }, context, events) => {
      const selection = state.selections[actorId];
      if (selection) {
        selection.instanceIds = [];
        selection.passed = true;
      }
      events.push({ type: 'commentPassed', playerId: actorId });
      revealIfSelectionComplete(state, context, events);
    },
  },

  chooseWinner: {
    validate: (state, { actorId, winnerId }) => {
      const error = requireOwner(state, actorId) ?? requirePhase(state, 'DISCUSSION');
      if (error) return error;
      if (!Object.hasOwn(state.table, winnerId)) {
        return engineError('INVALID_WINNER', 'Winner must have a revealed comment');
      }
      return undefined;
    },
    execute: (state, { winnerId }, context, events) => {
      resolveRound(state, winnerId, context, events);
    },
  },

  skipWinner: {
    validate: (state, { actorId }) =>
      requireOwner(state, actorId) ?? requirePhase(state, 'DISCUSSION'),
    execute: (state, _command, context, events) => {
      resolveRound(state, null, context, events);
    },
  },

  nextRound: {
    validate: (state, { actorId }) =>
      requireOwner(state, actorId) ?? requirePhase(state, 'ROUND_END'),
    execute: (state, _command, context, events) => {
      startNextRound(state, context, events);
    },
  },
};

function specFor(command: GameCommand): CommandSpec<GameCommand> | undefined {
  if (!Object.hasOwn(specs, command.type)) return undefined;
  return specs[command.type] as CommandSpec<GameCommand>;
}

/** Checks whether a command would be accepted, without copying or mutating state. */
export function validateCommand(state: GameState, command: GameCommand): EngineError | undefined {
  const spec = specFor(command);
  if (spec === undefined) return engineError('UNKNOWN_COMMAND', 'Unknown command');
  return spec.validate(state, command);
}

/**
 * Pure reducer. Works on a deep copy, so the input state is never mutated and a rejected command
 * leaves no trace.
 */
export function reduce(
  state: GameState,
  command: GameCommand,
  context: CommandContext,
): ReduceResult {
  const spec = specFor(command);
  if (spec === undefined) {
    return { ok: false, error: engineError('UNKNOWN_COMMAND', 'Unknown command') };
  }
  const error = spec.validate(state, command);
  if (error !== undefined) return { ok: false, error };
  const draft = cloneState(state);
  const events: GameEvent[] = [];
  spec.execute(draft, command, context, events);
  draft.version += 1;
  return { ok: true, state: draft, events };
}
