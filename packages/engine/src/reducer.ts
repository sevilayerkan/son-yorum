import type { GameCommand } from './commands.js';
import { discardCards, giveDrawn, handOf, isComment } from './deck.js';
import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import {
  beginTweet,
  closeVoting,
  discardZone,
  isPaused,
  isVoter,
  ownsRevealed,
  resolveSingle,
  resolveWinner,
  settleVote,
  endTurn,
  finishEmptyHands,
  giveTurn,
  pickOne,
  resumeAfter,
  resolveTweetIfReady,
  seatAfter,
  syncSonYorum,
  syncWait,
} from './flow.js';
import { isActive, owesComment, withoutId } from './players.js';
import {
  acceptAttack,
  beginSpecial,
  cancelOpen,
  confirmSelection,
  lockComments,
  randomConfirm,
  redirectAttack,
  requireTurn,
  shieldAttack,
  timeoutKeyboard,
  verifyAttack,
} from './play.js';
import type { CommandContext, GameState } from './types.js';

export type ReduceResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function known(state: GameState, playerId: string): EngineError | undefined {
  if (!Object.hasOwn(state.players, playerId))
    return engineError('UNKNOWN_PLAYER', 'Unknown player');
  return undefined;
}

function hasCommentCard(state: GameState, playerId: string): boolean {
  return handOf(state, playerId).some((id) => isComment(state, id));
}

function settle(state: GameState, context: CommandContext, events: GameEvent[]): void {
  if (state.phase !== 'FINISHED') syncSonYorum(state, context.now, events);
  syncWait(state, context.now);
  state.version += 1;
}

function autoDraw(
  state: GameState,
  actorId: string,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const prefer = hasCommentCard(state, actorId) ? 'any' : 'comment';
  giveDrawn(state, actorId, prefer, 'voluntary', events);
  endTurn(state, context, events);
  return undefined;
}

function randomPin(
  state: GameState,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  const pin = state.pin;
  if (pin === null) return engineError('NO_PIN_PENDING', 'No pin');
  const card = pickOne(state, handOf(state, pin.playerId));
  if (card !== null) {
    handOf(state, pin.playerId).splice(handOf(state, pin.playerId).indexOf(card), 1);
    state.discardPile.push(card);
    events.push({ type: 'pinDiscarded', playerId: pin.playerId });
  }
  const starter = isActive(state, pin.playerId) ? pin.playerId : seatAfter(state, pin.playerId);
  state.pin = null;
  beginTweet(state, starter, context, events);
  return undefined;
}

function run(
  state: GameState,
  command: GameCommand,
  context: CommandContext,
  events: GameEvent[],
): EngineError | undefined {
  switch (command.type) {
    case 'playComment': {
      const turn = requireTurn(state, command.actorId);
      if (turn) return turn;
      if (state.drawnCardId !== null)
        return engineError('CARD_NOT_PLAYABLE', 'Only the drawn card');
      return lockComments(
        state,
        command.actorId,
        command.instanceIds,
        command.floodId ?? null,
        command.pinId ?? null,
        null,
        context,
        events,
      );
    }
    case 'playSpecial': {
      const turn = requireTurn(state, command.actorId);
      if (turn) return turn;
      if (state.drawnCardId !== null && state.drawnCardId !== command.instanceId) {
        return engineError('CARD_NOT_PLAYABLE', 'Only the drawn card');
      }
      return beginSpecial(state, command.actorId, command.instanceId, context, events);
    }
    case 'confirmChoice':
      return confirmSelection(
        state,
        command.actorId,
        command.targetId,
        command.cardIds,
        context,
        events,
      );
    case 'cancelChoice':
      return cancelOpen(state, command.actorId, context.now);
    case 'saveKeyboard': {
      const draft = state.keyboard;
      if (draft === null || draft.playerId !== command.actorId) {
        return engineError('NO_OPEN_CHOICE', 'No draft');
      }
      if (command.text.length > 1600) return engineError('INVALID_TEXT', 'Too long');
      draft.text = command.text;
      return undefined;
    }
    case 'submitKeyboard': {
      const draft = state.keyboard;
      if (draft && draft.playerId === command.actorId) {
        draft.text = command.text;
        return timeoutKeyboard(state, context, events);
      }
      const turn = requireTurn(state, command.actorId);
      if (turn) return turn;
      if (state.drawnCardId !== null && state.drawnCardId !== command.instanceId) {
        return engineError('CARD_NOT_PLAYABLE', 'Only the drawn card');
      }
      return lockComments(
        state,
        command.actorId,
        [],
        null,
        null,
        { instanceId: command.instanceId, text: command.text },
        context,
        events,
      );
    }
    case 'drawCard': {
      const turn = requireTurn(state, command.actorId);
      if (turn) return turn;
      if (state.drawnCardId !== null) return engineError('DRAW_ALREADY_USED', 'Already drew');
      const prefer = hasCommentCard(state, command.actorId) ? 'any' : 'comment';
      const drawn = giveDrawn(state, command.actorId, prefer, 'voluntary', events);
      if (drawn === null) return engineError('NO_CARDS_AVAILABLE', 'No card');
      state.drawnCardId = drawn;
      state.drawDecision = { playerId: command.actorId, instanceId: drawn, startedAt: context.now };
      return undefined;
    }
    case 'keepDrawn': {
      const decision = state.drawDecision;
      if (decision === null || decision.playerId !== command.actorId) {
        return engineError('DRAW_DECISION_PENDING', 'No draw');
      }
      endTurn(state, context, events);
      return undefined;
    }
    case 'playDrawn': {
      const decision = state.drawDecision;
      if (decision === null || decision.playerId !== command.actorId) {
        return engineError('DRAW_DECISION_PENDING', 'No draw');
      }
      const instanceId = decision.instanceId;
      state.drawDecision = null;
      if (isComment(state, instanceId)) {
        return lockComments(
          state,
          command.actorId,
          [instanceId],
          null,
          null,
          null,
          context,
          events,
        );
      }
      return beginSpecial(state, command.actorId, instanceId, context, events);
    }
    case 'respondAttack': {
      const attack = state.pendingAttack;
      if (attack === null) return engineError('NO_PENDING_ATTACK', 'No attack');
      if (attack.targetId !== command.actorId)
        return engineError('NOT_ATTACK_TARGET', 'Not the target');
      if (command.action === 'accept') {
        acceptAttack(state, context, events);
        return undefined;
      }
      if (command.action === 'shield') {
        if (command.instanceId === undefined) return engineError('CARD_NOT_IN_HAND', 'Shield');
        return shieldAttack(state, command.actorId, command.instanceId, context, events);
      }
      if (command.action === 'verify') {
        if (command.instanceId === undefined) return engineError('CARD_NOT_IN_HAND', 'Mavi tik');
        return verifyAttack(state, command.actorId, command.instanceId, context, events);
      }
      if (command.instanceId === undefined || command.targetId === undefined) {
        return engineError('INVALID_TARGET', 'Redirect needs a target');
      }
      return redirectAttack(
        state,
        command.actorId,
        command.instanceId,
        command.targetId,
        context,
        events,
      );
    }
    case 'callLast': {
      const incident = state.sonYorum[command.actorId];
      if (
        incident === undefined ||
        incident.status === 'called' ||
        handOf(state, command.actorId).length !== 1
      ) {
        return engineError('CANNOT_CALL_LAST', 'Cannot call');
      }
      incident.status = 'called';
      events.push({ type: 'lastCalled', playerId: command.actorId });
      return undefined;
    }
    case 'reportLast': {
      if (command.actorId === command.targetId || !isActive(state, command.actorId)) {
        return engineError('NOT_REPORTABLE', 'Invalid report');
      }
      const incident = state.sonYorum[command.targetId];
      if (
        incident === undefined ||
        incident.status !== 'reportable' ||
        !isActive(state, command.targetId) ||
        handOf(state, command.targetId).length !== 1
      ) {
        return engineError('NOT_REPORTABLE', 'Invalid report');
      }
      state.sonYorum = withoutId(state.sonYorum, command.targetId);
      giveDrawn(state, command.targetId, 'any', 'lastCallPenalty', events);
      giveDrawn(state, command.targetId, 'any', 'lastCallPenalty', events);
      events.push({
        type: 'lastReported',
        reporterId: command.actorId,
        targetId: command.targetId,
        correct: true,
      });
      return undefined;
    }
    case 'chooseWinner': {
      if (state.phase !== 'EVALUATION') return engineError('INVALID_PHASE', 'Not evaluating');
      if (command.actorId !== state.ownerId) return engineError('NOT_OWNER', 'Host only');
      const vote = state.vote ?? null;
      if (vote?.stage === 'voting') return engineError('VOTING_OPEN', 'Voting is open');
      const winnerId = ownsRevealed(state, command.commentInstanceId);
      if (winnerId === null) return engineError('INVALID_WINNER', 'Unknown comment');
      if (vote?.stage === 'tieBreak' && !vote.tiedIds.includes(command.commentInstanceId)) {
        return engineError('NOT_TIED', 'Pick a tied comment');
      }
      const via = vote?.stage === 'tieBreak' ? 'tieBreak' : 'host';
      resolveWinner(state, winnerId, command.commentInstanceId, via, context, events);
      return undefined;
    }
    case 'castVote': {
      if (state.phase !== 'EVALUATION') return engineError('INVALID_PHASE', 'Not evaluating');
      const vote = state.vote ?? null;
      if (vote === null) return engineError('NOT_VOTING', 'Host selection');
      if (vote.stage !== 'voting') return engineError('VOTING_CLOSED', 'Voting closed');
      if (!isVoter(state, command.actorId, context)) {
        return engineError('NOT_A_VOTER', 'Not a voter');
      }
      if (Object.hasOwn(vote.ballots, command.actorId)) {
        return engineError('ALREADY_VOTED', 'Already voted');
      }
      if (isPaused(state, context)) return engineError('VOTING_PAUSED', 'Paused');
      if (ownsRevealed(state, command.commentInstanceId) === null) {
        return engineError('INVALID_WINNER', 'Unknown comment');
      }
      vote.ballots[command.actorId] = command.commentInstanceId;
      events.push({ type: 'voteCast', votedCount: Object.keys(vote.ballots).length });
      settleVote(state, context, events);
      return undefined;
    }
    case 'syncVote': {
      if (!settleVote(state, context, events)) return engineError('NOTHING_TO_DO', 'Still voting');
      return undefined;
    }
    case 'pinDiscard': {
      if (state.phase !== 'PIN_BONUS' || state.pin?.playerId !== command.actorId) {
        return engineError('NO_PIN_PENDING', 'No pin');
      }
      const hand = handOf(state, command.actorId);
      if (!hand.includes(command.instanceId)) return engineError('CARD_NOT_IN_HAND', 'Not in hand');
      state.hands[command.actorId] = hand.filter((id) => id !== command.instanceId);
      state.discardPile.push(command.instanceId);
      events.push({ type: 'pinDiscarded', playerId: command.actorId });
      const starter = isActive(state, command.actorId)
        ? command.actorId
        : seatAfter(state, command.actorId);
      state.pin = null;
      beginTweet(state, starter, context, events);
      return undefined;
    }
    case 'approveJoin': {
      if (command.actorId !== state.ownerId) return engineError('NOT_OWNER', 'Host only');
      if (state.phase === 'FINISHED') return engineError('JOIN_CLOSED', 'Game over');
      const existing = state.players[command.playerId];
      if (existing?.status === 'finished') return engineError('JOIN_CLOSED', 'Already finished');
      const occupied = state.seatOrder.filter((id) => state.players[id]?.status !== 'left').length;
      if (occupied + state.pendingJoins.length >= 16) return engineError('ROOM_FULL', 'Full');
      const joinOrder =
        Math.max(
          0,
          ...Object.values(state.players).map((player) => player.joinOrder),
          ...state.pendingJoins.map((join) => join.joinOrder),
        ) + 1;
      state.pendingJoins.push({
        id: command.playerId,
        nickname: command.nickname,
        joinOrder,
      });
      events.push({ type: 'joinQueued', playerId: command.playerId, nickname: command.nickname });
      return undefined;
    }
    case 'leaveGame': {
      const player = state.players[command.actorId];
      if (player === undefined) return engineError('UNKNOWN_PLAYER', 'Unknown player');
      const queued = state.pendingJoins.findIndex((join) => join.id === command.actorId);
      if (queued >= 0) {
        state.pendingJoins.splice(queued, 1);
        return undefined;
      }
      if (player.status !== 'active') return engineError('PLAYER_NOT_ACTIVE', 'Not active');
      if (state.pendingAttack?.targetId === command.actorId) {
        const resume = state.pendingAttack.resumeAfterId;
        state.discardPile.push(...state.pendingAttack.cardIds);
        state.pendingAttack = null;
        state.attackStartedAt = null;
        discardZone(state, command.actorId);
        player.status = 'left';
        state.leftPlayerIds.push(command.actorId);
        events.push({ type: 'playerLeft', playerId: command.actorId });
        resumeAfter(state, resume, context, events);
        return undefined;
      }
      if (state.choice?.playerId === command.actorId) state.choice = null;
      if (state.keyboard?.playerId === command.actorId) state.keyboard = null;
      if (state.pin?.playerId === command.actorId) {
        state.pin = null;
        discardZone(state, command.actorId);
        player.status = 'left';
        state.leftPlayerIds.push(command.actorId);
        events.push({ type: 'playerLeft', playerId: command.actorId });
        if (!finishEmptyHands(state, context, events)) {
          beginTweet(state, seatAfter(state, command.actorId), context, events);
        }
        return undefined;
      }
      if (state.phase === 'EVALUATION') {
        // A revealed comment stays in the contest, and so does any ballot already cast.
        discardCards(state, handOf(state, command.actorId));
        state.hands[command.actorId] = [];
      } else discardZone(state, command.actorId);
      player.status = 'left';
      state.leftPlayerIds.push(command.actorId);
      state.sonYorum = withoutId(state.sonYorum, command.actorId);
      state.blocks = state.blocks.filter((id) => id !== command.actorId);
      state.shadowBanned = state.shadowBanned.filter((id) => id !== command.actorId);
      state.verified = state.verified.filter((id) => id !== command.actorId);
      state.excused = state.excused.filter((id) => id !== command.actorId);
      events.push({ type: 'playerLeft', playerId: command.actorId });
      if (finishEmptyHands(state, context, events)) return undefined;
      if (
        state.phase === 'TURN' &&
        (state.turnPlayerId === command.actorId || state.turnPlayerId === null)
      ) {
        state.turnPlayerId = command.actorId;
        endTurn(state, context, events);
      } else {
        resolveTweetIfReady(state, context, events);
        settleVote(state, context, events);
      }
      return undefined;
    }
    case 'transferOwner': {
      if (command.actorId !== state.ownerId) return engineError('NOT_OWNER', 'Host only');
      if (!Object.hasOwn(state.players, command.newOwnerId)) {
        return engineError('UNKNOWN_PLAYER', 'Unknown player');
      }
      state.ownerId = command.newOwnerId;
      events.push({ type: 'ownerChanged', ownerId: command.newOwnerId });
      return undefined;
    }
    case 'autoAct': {
      if (command.kind === 'evaluation') {
        const single: GameEvent[] = [];
        if (!resolveSingle(state, context, single)) {
          return engineError('NOTHING_TO_DO', 'No auto');
        }
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'evaluation' });
        events.push(...single);
        return undefined;
      }
      if (command.kind === 'vote') {
        if (state.phase !== 'EVALUATION' || state.vote?.stage !== 'voting') {
          return engineError('NOTHING_TO_DO', 'Not voting');
        }
        if (isPaused(state, context)) return engineError('NOTHING_TO_DO', 'Paused');
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'vote' });
        closeVoting(state, 'timeout', context, events);
        return undefined;
      }
      if (command.kind === 'sonYorum') {
        const incident = state.sonYorum[command.actorId];
        if (incident === undefined || incident.status !== 'grace') {
          return engineError('NOTHING_TO_DO', 'No grace');
        }
        incident.status = 'reportable';
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'sonYorum' });
        return undefined;
      }
      if (command.kind === 'turn') {
        if (state.turnPlayerId !== command.actorId)
          return engineError('NOTHING_TO_DO', 'Not waiting');
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'turn' });
        return autoDraw(state, command.actorId, context, events);
      }
      if (command.kind === 'drawDecision') {
        if (state.drawDecision?.playerId !== command.actorId)
          return engineError('NOTHING_TO_DO', 'Not waiting');
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'drawDecision' });
        endTurn(state, context, events);
        return undefined;
      }
      if (command.kind === 'choice') {
        if (state.choice?.playerId !== command.actorId)
          return engineError('NOTHING_TO_DO', 'Not waiting');
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'choice' });
        return randomConfirm(state, context, events);
      }
      if (command.kind === 'keyboard') {
        if (state.keyboard?.playerId !== command.actorId)
          return engineError('NOTHING_TO_DO', 'Not waiting');
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'keyboard' });
        return timeoutKeyboard(state, context, events);
      }
      if (command.kind === 'attack') {
        if (state.pendingAttack?.targetId !== command.actorId)
          return engineError('NOTHING_TO_DO', 'Not waiting');
        events.push({ type: 'autoActed', playerId: command.actorId, kind: 'attack' });
        acceptAttack(state, context, events);
        return undefined;
      }
      if (state.pin?.playerId !== command.actorId)
        return engineError('NOTHING_TO_DO', 'Not waiting');
      events.push({ type: 'autoActed', playerId: command.actorId, kind: 'pin' });
      return randomPin(state, context, events);
    }
    case 'connectionLapsed': {
      if (!isActive(state, command.actorId)) return engineError('PLAYER_NOT_ACTIVE', 'Not active');
      if (state.lapsedIds.includes(command.actorId))
        return engineError('NOTHING_TO_DO', 'Already lapsed');
      state.lapsedIds.push(command.actorId);
      if (!Object.hasOwn(state.submissions, command.actorId)) state.excused.push(command.actorId);
      events.push({ type: 'autoActed', playerId: command.actorId, kind: 'turn' });
      if (state.pendingAttack?.targetId === command.actorId) {
        acceptAttack(state, context, events);
        return undefined;
      }
      if (state.choice?.playerId === command.actorId) return randomConfirm(state, context, events);
      if (state.keyboard?.playerId === command.actorId)
        return timeoutKeyboard(state, context, events);
      if (
        state.drawDecision?.playerId === command.actorId ||
        state.turnPlayerId === command.actorId
      ) {
        endTurn(state, context, events);
        return undefined;
      }
      if (state.pin?.playerId === command.actorId) return randomPin(state, context, events);
      resolveTweetIfReady(state, context, events);
      settleVote(state, context, events);
      return undefined;
    }
    case 'reconnect': {
      const missing = known(state, command.actorId);
      if (missing) return missing;
      const wasLapsed = state.lapsedIds.includes(command.actorId);
      const wasExcused = state.excused.includes(command.actorId);
      state.lapsedIds = state.lapsedIds.filter((id) => id !== command.actorId);
      if (
        command.restore &&
        isActive(state, command.actorId) &&
        !Object.hasOwn(state.submissions, command.actorId)
      ) {
        state.excused = state.excused.filter((id) => id !== command.actorId);
      }
      const seated =
        state.phase === 'TURN' &&
        state.turnPlayerId === null &&
        state.pendingAttack === null &&
        owesComment(state, command.actorId);
      if (seated) giveTurn(state, command.actorId, context, events);
      const needsGrace =
        isActive(state, command.actorId) &&
        (state.hands[command.actorId]?.length ?? 0) === 1 &&
        state.sonYorum[command.actorId] === undefined;
      if (
        !wasLapsed &&
        state.excused.includes(command.actorId) === wasExcused &&
        !seated &&
        !needsGrace
      ) {
        return engineError('NOTHING_TO_DO', 'Already here');
      }
      return undefined;
    }
    default:
      return engineError('UNKNOWN_COMMAND', 'Unknown command');
  }
}

export function reduce(
  state: GameState,
  command: GameCommand,
  context: CommandContext,
): ReduceResult {
  const next = cloneState(state);
  const events: GameEvent[] = [];
  const error = run(next, command, context, events);
  if (error) return { ok: false, error };
  settle(next, context, events);
  return { ok: true, state: next, events };
}
