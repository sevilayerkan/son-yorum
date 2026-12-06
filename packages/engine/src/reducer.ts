import type { GameCommand, SelectCommentCommand } from './commands.js';
import { availableDrawCount, discardCards, drawCards } from './deck.js';
import {
  cardInHand,
  completeNoteReselect,
  executeAttackResponse,
  executePlay,
  resolvePlayContext,
  validateAttackResponse,
  validatePlayPayload,
} from './effects.js';
import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import { settle } from './finish.js';
import { autoActionFor, canQueueJoin, removeLeavingPlayer } from './lifecycle.js';
import { removeFromHand, setPhase } from './phase.js';
import { isActive, isParticipant, isShadowBanned } from './players.js';
import { randomInt } from './rng.js';
import {
  completePinDiscard,
  completeTurn,
  ensureCommentSlot,
  resolveRound,
  maybeCloseSpecials,
  revealIfSelectionComplete,
  settleSpecial,
  startNextRound,
} from './round.js';
import type { CommandContext, GameState, Selection } from './types.js';

export const KEYBOARD_TEXT_MAX = 200;

const graphemes = new Intl.Segmenter('tr', { granularity: 'grapheme' });

/** User-perceived characters, so an emoji or a letter with a diacritic counts once. */
export function characterCount(text: string): number {
  return Array.from(graphemes.segment(text)).length;
}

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
  if (!isActive(state, playerId)) return engineError('PLAYER_NOT_ACTIVE', 'Player is not active');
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
  if (selection === undefined) {
    if (state.phase === 'SPECIAL_TURNS' && isParticipant(state, playerId)) return undefined;
    return engineError('PLAYER_NOT_ACTIVE', 'Player is not selecting');
  }
  if (selection.locked || selection.passed) {
    return engineError('SELECTION_LOCKED', 'Selection is already final');
  }
  return undefined;
}

function requireTurn(
  state: GameState,
  playerId: string,
  phase: 'SPECIAL_TURNS' | 'NOTE_WINDOW',
): EngineError | undefined {
  const error = requireActivePlayer(state, playerId) ?? requirePhase(state, phase);
  if (error) return error;
  if (phase === 'SPECIAL_TURNS' && state.pendingAttack) {
    return engineError('ATTACK_PENDING', 'An attack must be answered');
  }
  if (phase === 'NOTE_WINDOW' && state.noteReselect) {
    return engineError('NOTE_PENDING', 'A note is being resolved');
  }
  if (state.turn.currentPlayerId !== playerId) {
    return engineError('NOT_YOUR_TURN', 'It is not your turn');
  }
  return undefined;
}

function requireSelecting(state: GameState, playerId: string): EngineError | undefined {
  const active = requireActivePlayer(state, playerId);
  if (active) return active;
  if (state.phase === 'SPECIAL_TURNS' || state.phase === 'COMMENT_SELECTION') {
    return requireOpenSelection(state, playerId);
  }
  return engineError('INVALID_PHASE', 'Comments cannot be chosen now');
}

/** Voluntary draw and exchange share one right per round, on own turn or while selecting. */
function requireDrawRight(state: GameState, playerId: string): EngineError | undefined {
  const error = requireActivePlayer(state, playerId);
  if (error) return error;
  if (state.phase === 'SPECIAL_TURNS') {
    if (state.pendingAttack) return engineError('ATTACK_PENDING', 'An attack must be answered');
    if (!isParticipant(state, playerId)) {
      return engineError('PLAYER_NOT_ACTIVE', 'Player is not taking part');
    }
  } else if (state.phase === 'COMMENT_SELECTION') {
    const selectionError = requireOpenSelection(state, playerId);
    if (selectionError) return selectionError;
  } else {
    return engineError('INVALID_PHASE', 'Cannot draw in this phase');
  }
  if (state.voluntaryDrawUsedBy.includes(playerId)) {
    return engineError('DRAW_ALREADY_USED', 'Voluntary draw already used this round');
  }
  if (availableDrawCount(state) === 0) {
    return engineError('NO_CARDS_AVAILABLE', 'No cards left to draw');
  }
  return undefined;
}

function selectionCardIds(selection: Selection | undefined): string[] {
  if (selection === undefined) return [];
  return [
    ...selection.commentIds,
    ...[selection.keyboard?.instanceId, selection.floodId, selection.pinId].filter(
      (id): id is string => typeof id === 'string',
    ),
  ];
}

function validateSelection(
  state: GameState,
  command: SelectCommentCommand,
): EngineError | undefined {
  const { actorId, instanceIds, keyboard, floodId, pinId } = command;
  const error = requireSelecting(state, actorId);
  if (error) return error;
  if (!Array.isArray(instanceIds)) return engineError('INVALID_SELECTION', 'Invalid selection');

  const all = [...instanceIds, keyboard?.instanceId, floodId, pinId].filter(
    (id) => id !== undefined,
  );
  if (new Set(all).size !== all.length) {
    return engineError('INVALID_SELECTION', 'A card can be used only once');
  }
  for (const id of instanceIds) {
    const card = cardInHand(state, actorId, id);
    if (card === undefined) return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
    if (card.kind !== 'comment') {
      return engineError('INVALID_SELECTION', 'Only comment cards can be entered');
    }
  }
  const specials: [string | undefined, string][] = [
    [keyboard?.instanceId, 'keyboard'],
    [floodId, 'flood'],
    [pinId, 'pin'],
  ];
  for (const [id, effect] of specials) {
    if (id === undefined) continue;
    const card = cardInHand(state, actorId, id);
    if (card === undefined) return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
    if (card.effectId !== effect) return engineError('INVALID_CARD', `${effect} card required`);
  }

  if (keyboard !== undefined) {
    if (floodId !== undefined || instanceIds.length !== 0) {
      return engineError('INVALID_SELECTION', 'Klavye delikanlısı replaces the comment');
    }
    const text = typeof keyboard.text === 'string' ? keyboard.text.trim() : '';
    if (
      text.length === 0 ||
      text.length > KEYBOARD_TEXT_MAX * 8 ||
      characterCount(text) > KEYBOARD_TEXT_MAX
    ) {
      return engineError('INVALID_TEXT', `Text must be 1-${KEYBOARD_TEXT_MAX} characters`);
    }
  } else if (instanceIds.length !== (floodId === undefined ? 1 : 2)) {
    return engineError('INVALID_SELECTION', 'Wrong number of comments');
  }

  const usesSpecial = keyboard !== undefined || floodId !== undefined || pinId !== undefined;
  if (usesSpecial && isShadowBanned(state, actorId)) {
    return engineError('SHADOW_BANNED', 'Shadow banned players cannot play special cards');
  }
  if (
    (keyboard !== undefined || floodId !== undefined) &&
    state.activeCardUsedBy.includes(actorId)
  ) {
    return engineError('ACTIVE_LIMIT_REACHED', 'Active special card already used this round');
  }
  return undefined;
}

const specs: CommandSpecs = {
  passSpecial: {
    validate: (state, { actorId }) => {
      const error = requireActivePlayer(state, actorId) ?? requirePhase(state, 'SPECIAL_TURNS');
      if (error) return error;
      if (!isParticipant(state, actorId)) {
        return engineError('PLAYER_NOT_ACTIVE', 'Player is not taking part');
      }
      if (state.pendingAttack) return engineError('ATTACK_PENDING', 'An attack must be answered');
      if (state.turn.actedPlayerIds.includes(actorId)) {
        return engineError('INVALID_PHASE', 'Special already settled');
      }
      return undefined;
    },
    execute: (state, { actorId }, context, events) => {
      events.push({ type: 'specialPassed', playerId: actorId });
      settleSpecial(state, actorId, context, events);
    },
  },

  drawCard: {
    validate: (state, { actorId }) => requireDrawRight(state, actorId),
    execute: (state, { actorId }, _context, events) => {
      state.voluntaryDrawUsedBy.push(actorId);
      drawCards(state, actorId, 1, 'voluntary', events);
    },
  },

  exchangeSpecial: {
    validate: (state, { actorId, instanceId }) => {
      const error = requireDrawRight(state, actorId);
      if (error) return error;
      const card = cardInHand(state, actorId, instanceId);
      if (card === undefined) return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
      if (card.kind !== 'special') return engineError('INVALID_CARD', 'Not a special card');
      if (selectionCardIds(state.selections[actorId]).includes(instanceId)) {
        return engineError('INVALID_SELECTION', 'Card is part of your selection');
      }
      return undefined;
    },
    execute: (state, { actorId, instanceId }, _context, events) => {
      removeFromHand(state, actorId, [instanceId]);
      state.voluntaryDrawUsedBy.push(actorId);
      events.push({ type: 'specialExchanged', playerId: actorId });
      drawCards(state, actorId, 1, 'exchange', events);
      discardCards(state, [instanceId]);
    },
  },

  playSpecial: {
    validate: (state, command) => {
      const play = resolvePlayContext(state, command.actorId, command.instanceId);
      if ('code' in play) return play;
      return validatePlayPayload(state, command, play);
    },
    execute: (state, command, context, events) => {
      const play = resolvePlayContext(state, command.actorId, command.instanceId);
      if ('code' in play) return;
      executePlay(state, command, play, context, events);
    },
  },

  respondAttack: {
    validate: validateAttackResponse,
    execute: executeAttackResponse,
  },

  selectComment: {
    validate: validateSelection,
    execute: (state, command) => {
      const selection = ensureCommentSlot(state, command.actorId);
      selection.commentIds = [...command.instanceIds];
      selection.keyboard = command.keyboard
        ? { instanceId: command.keyboard.instanceId, text: command.keyboard.text.trim() }
        : null;
      selection.floodId = command.floodId ?? null;
      selection.pinId = command.pinId ?? null;
    },
  },

  lockComment: {
    validate: (state, { actorId }) => {
      const error = requireSelecting(state, actorId);
      if (error) return error;
      const selection = state.selections[actorId];
      if (selection === undefined || (selection.commentIds.length === 0 && !selection.keyboard)) {
        return engineError('NO_SELECTION', 'Select a comment first');
      }
      return undefined;
    },
    execute: (state, { actorId }, context, events) => {
      const selection = state.selections[actorId];
      if (selection === undefined) return;
      selection.locked = true;
      if (selection.keyboard || selection.floodId !== null) state.activeCardUsedBy.push(actorId);
      events.push({ type: 'commentLocked', playerId: actorId });
      revealIfSelectionComplete(state, context, events);
    },
  },

  passComment: {
    validate: (state, { actorId }) => requireSelecting(state, actorId),
    execute: (state, { actorId }, context, events) => {
      const selection = state.selections[actorId] ?? ensureCommentSlot(state, actorId);
      Object.assign(selection, {
        commentIds: [],
        keyboard: null,
        floodId: null,
        pinId: null,
        passed: true,
      });
      events.push({ type: 'commentPassed', playerId: actorId });
      revealIfSelectionComplete(state, context, events);
    },
  },

  passNote: {
    validate: (state, { actorId }) => requireTurn(state, actorId, 'NOTE_WINDOW'),
    execute: (state, { actorId }, context, events) => {
      events.push({ type: 'notePassed', playerId: actorId });
      completeTurn(state, context, events);
    },
  },

  reselectComment: {
    validate: (state, { actorId, instanceId }) => {
      const error = requireActivePlayer(state, actorId) ?? requirePhase(state, 'NOTE_WINDOW');
      if (error) return error;
      if (state.noteReselect?.targetId !== actorId) {
        return engineError('NO_NOTE_PENDING', 'No comment to replace');
      }
      if (cardInHand(state, actorId, instanceId)?.kind !== 'comment') {
        return engineError('INVALID_CARD', 'Choose a comment card from your hand');
      }
      return undefined;
    },
    execute: (state, { instanceId }, context, events) => {
      completeNoteReselect(state, instanceId, context, events);
    },
  },

  pinDiscard: {
    validate: (state, { actorId, instanceId }) => {
      const error = requirePhase(state, 'RESOLUTION');
      if (error) return error;
      if (state.pendingPinPlayerId !== actorId) {
        return engineError('NO_PIN_PENDING', 'No pinned win to resolve');
      }
      if (cardInHand(state, actorId, instanceId) === undefined) {
        return engineError('CARD_NOT_IN_HAND', 'Card is not in your hand');
      }
      return undefined;
    },
    execute: (state, { actorId, instanceId }, context, events) => {
      completePinDiscard(state, actorId, instanceId, context, events);
    },
  },

  callLast: {
    validate: (state, { actorId }) => {
      const error = requireActivePlayer(state, actorId);
      if (error) return error;
      if (state.lastCalls[actorId]?.status !== 'pending') {
        return engineError('CANNOT_CALL_LAST', 'Nothing to call');
      }
      return undefined;
    },
    execute: (state, { actorId }, _context, events) => {
      const record = state.lastCalls[actorId];
      if (record) record.status = 'called';
      events.push({ type: 'lastCalled', playerId: actorId });
    },
  },

  reportLast: {
    validate: (state, { actorId, targetId }) => {
      const error = requireActivePlayer(state, actorId);
      if (error) return error;
      if (state.phase === 'FINISHED') return engineError('INVALID_PHASE', 'Game is over');
      if (
        typeof targetId !== 'string' ||
        targetId === actorId ||
        !Object.hasOwn(state.players, targetId)
      ) {
        return engineError('INVALID_TARGET', 'Invalid target');
      }
      return undefined;
    },
    execute: (state, { actorId, targetId }, _context, events) => {
      const correct = isActive(state, targetId) && state.lastCalls[targetId]?.status === 'pending';
      events.push({ type: 'lastReported', reporterId: actorId, targetId, correct });
      if (correct) {
        Reflect.deleteProperty(state.lastCalls, targetId);
        drawCards(state, targetId, 2, 'lastCallPenalty', events);
      } else {
        drawCards(state, actorId, 2, 'falseReport', events);
      }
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

  approveJoin: {
    validate: (state, { actorId, playerId, nickname }) => {
      const error = requireOwner(state, actorId);
      if (error) return error;
      if (state.phase === 'FINISHED' || state.rankings.length > 0) {
        return engineError('JOIN_CLOSED', 'Late joining is closed');
      }
      if (!canQueueJoin(state)) return engineError('ROOM_FULL', 'The room is full');
      if (
        typeof playerId !== 'string' ||
        playerId.length === 0 ||
        Object.hasOwn(state.players, playerId) ||
        state.pendingJoins.some((join) => join.id === playerId)
      ) {
        return engineError('INVALID_PLAYERS', 'Player already in the game');
      }
      if (typeof nickname !== 'string' || nickname.trim().length === 0) {
        return engineError('INVALID_PLAYERS', 'Nickname required');
      }
      return undefined;
    },
    execute: (state, { playerId, nickname }, _context, events) => {
      state.pendingJoins.push({ id: playerId, nickname });
      events.push({ type: 'joinQueued', playerId, nickname });
    },
  },

  leaveGame: {
    validate: (state, { actorId }) => {
      if (state.pendingJoins.some((join) => join.id === actorId)) return undefined;
      const error = requireActivePlayer(state, actorId);
      if (error) return error;
      if (state.phase === 'FINISHED') return engineError('INVALID_PHASE', 'Game is over');
      if (state.ownerId === actorId) {
        return engineError('OWNER_MUST_TRANSFER', 'Transfer ownership before leaving');
      }
      return undefined;
    },
    execute: (state, { actorId }, context, events) => {
      if (!Object.hasOwn(state.players, actorId)) {
        state.pendingJoins = state.pendingJoins.filter((join) => join.id !== actorId);
        return;
      }
      const attack = state.pendingAttack;
      const wasNoteTarget = state.noteReselect?.targetId === actorId;
      const wasPinWinner = state.pendingPinPlayerId === actorId;
      removeLeavingPlayer(state, actorId);
      events.push({ type: 'playerLeft', playerId: actorId });
      if (attack?.targetId === actorId) {
        discardCards(state, attack.cardIds);
        state.pendingAttack = null;
        settleSpecial(state, attack.initiatorId, context, events);
      }
      if (wasNoteTarget) {
        state.noteReselect = null;
        completeTurn(state, context, events);
      }
      if (wasPinWinner) {
        state.pendingPinPlayerId = null;
        setPhase(state, 'ROUND_END', context, events);
      }
      if (state.phase === 'SPECIAL_TURNS') maybeCloseSpecials(state, context, events);
      if (state.phase === 'COMMENT_SELECTION') revealIfSelectionComplete(state, context, events);
    },
  },

  transferOwner: {
    validate: (state, { actorId, newOwnerId }) => {
      const error = requireOwner(state, actorId);
      if (error) return error;
      if (
        typeof newOwnerId !== 'string' ||
        newOwnerId === actorId ||
        !Object.hasOwn(state.players, newOwnerId) ||
        state.players[newOwnerId]?.status === 'left'
      ) {
        return engineError('INVALID_TARGET', 'Invalid new owner');
      }
      return undefined;
    },
    execute: (state, { newOwnerId }, _context, events) => {
      state.ownerId = newOwnerId;
      events.push({ type: 'ownerChanged', ownerId: newOwnerId });
    },
  },

  autoAct: {
    validate: (state, { actorId }) =>
      Object.hasOwn(state.players, actorId) && autoActionFor(state, actorId) !== null
        ? undefined
        : engineError('NOTHING_TO_DO', 'Nothing to do for this player'),
    execute: (state, { actorId }, context, events) => {
      const kind = autoActionFor(state, actorId);
      if (kind === null) return;
      events.push({ type: 'autoActed', playerId: actorId, kind });
      switch (kind) {
        case 'specialTurn':
          specs.passSpecial.execute(state, { type: 'passSpecial', actorId }, context, events);
          break;
        case 'attack':
          executeAttackResponse(
            state,
            { type: 'respondAttack', actorId, action: 'accept' },
            context,
            events,
          );
          break;
        case 'selection':
          specs.passComment.execute(state, { type: 'passComment', actorId }, context, events);
          break;
        case 'noteTurn':
          specs.passNote.execute(state, { type: 'passNote', actorId }, context, events);
          break;
        case 'noteReselect':
          events.push({ type: 'noteKept', playerId: actorId });
          state.noteReselect = null;
          completeTurn(state, context, events);
          break;
        case 'pin': {
          const hand = state.hands[actorId] ?? [];
          const card = hand[randomInt(state, hand.length)];
          if (card !== undefined) completePinDiscard(state, actorId, card, context, events);
          break;
        }
        default:
          break;
      }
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
  settle(draft, command.actorId, context, events);
  draft.version += 1;
  return { ok: true, state: draft, events };
}
