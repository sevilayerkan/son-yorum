import type { AwaitKind, GameState } from './types.js';

export const CHOICE_MS = 15_000;
export const KEYBOARD_MS = 90_000;
export const DRAW_DECISION_MS = 10_000;
export const SON_YORUM_MS = 10_000;
export const PIN_MS = 15_000;
/** The longest a normal turn may last when the lobby leaves the normal timer unset. */
export const MAX_TURN_MS = 120_000;

/**
 * The normal turn budget. An unset (unlimited) normal timer still caps a turn at
 * MAX_TURN_MS, so it behaves exactly like the 2-minute lobby setting.
 */
export function turnBudgetMs(state: GameState): number {
  return state.settings.timers.normalTurnMs ?? MAX_TURN_MS;
}

/** Revealed comments that can win. Each Flood comment and each Klavye text counts once. */
export function revealedCount(state: GameState): number {
  let count = 0;
  for (const submission of Object.values(state.submissions)) {
    count += submission.commentIds.length;
    if (submission.keyboardText !== null && submission.supportIds.length > 0) count += 1;
  }
  return count;
}

/** EVALUATION with one comment and no vote: the system resolves it at once. */
function singleComment(state: GameState): boolean {
  return state.phase === 'EVALUATION' && !state.vote && revealedCount(state) === 1;
}

export interface AwaitedAction {
  playerId: string;
  kind: AwaitKind;
  startedAt: number;
  durationMs: number | null;
}

export function deadlineDuration(state: GameState, kind: AwaitKind): number | null {
  switch (kind) {
    case 'turn':
      return turnBudgetMs(state);
    case 'attack':
      return state.settings.timers.reactionMs;
    case 'evaluation':
      return state.settings.timers.evaluationMs;
    case 'vote':
      return state.settings.timers.voteMs ?? null;
    case 'drawDecision':
      return DRAW_DECISION_MS;
    case 'choice':
      return CHOICE_MS;
    case 'keyboard':
      return KEYBOARD_MS;
    case 'pin':
      return PIN_MS;
    case 'sonYorum':
      return SON_YORUM_MS;
  }
}

/**
 * Every clock the server may fire. Evaluation, tie-break and the zero-vote host pick are
 * reminders and are included with their duration. The voting clock closes the vote.
 */
export function awaitedActions(state: GameState): AwaitedAction[] {
  if (state.phase === 'FINISHED') return [];
  const actions: AwaitedAction[] = [];
  if (state.phase === 'EVALUATION') {
    const vote = state.vote ?? null;
    const voting = vote?.stage === 'voting';
    // The voting clock belongs to the room; the owner id only gives it a stable key.
    actions.push({
      playerId: state.ownerId,
      kind: voting ? 'vote' : 'evaluation',
      startedAt: vote === null ? state.phaseStartedAt : vote.stageStartedAt,
      durationMs: singleComment(state)
        ? 0
        : deadlineDuration(state, voting ? 'vote' : 'evaluation'),
    });
  } else if (state.phase === 'PIN_BONUS' && state.pin) {
    actions.push({
      playerId: state.pin.playerId,
      kind: 'pin',
      startedAt: state.pin.startedAt,
      durationMs: PIN_MS,
    });
  } else if (state.pendingAttack && state.attackStartedAt !== null) {
    actions.push({
      playerId: state.pendingAttack.targetId,
      kind: 'attack',
      startedAt: state.attackStartedAt,
      durationMs: deadlineDuration(state, 'attack'),
    });
  } else if (state.choice && state.choiceWindowStartedAt !== null) {
    actions.push({
      playerId: state.choice.playerId,
      kind: 'choice',
      startedAt: state.choiceWindowStartedAt,
      durationMs: CHOICE_MS,
    });
  } else if (state.keyboard && state.keyboardWindowStartedAt !== null) {
    actions.push({
      playerId: state.keyboard.playerId,
      kind: 'keyboard',
      startedAt: state.keyboardWindowStartedAt,
      durationMs: KEYBOARD_MS,
    });
  } else if (state.drawDecision) {
    actions.push({
      playerId: state.drawDecision.playerId,
      kind: 'drawDecision',
      startedAt: state.drawDecision.startedAt,
      durationMs: deadlineDuration(state, 'drawDecision'),
    });
  } else if (state.phase === 'TURN' && state.turnPlayerId !== null) {
    actions.push({
      playerId: state.turnPlayerId,
      kind: 'turn',
      startedAt: state.turnStartedAt,
      durationMs: deadlineDuration(state, 'turn'),
    });
  }
  for (const [playerId, incident] of Object.entries(state.sonYorum)) {
    if (incident.status !== 'grace') continue;
    actions.push({
      playerId,
      kind: 'sonYorum',
      startedAt: incident.openedAt,
      durationMs: SON_YORUM_MS,
    });
  }
  return actions;
}

/**
 * Timer expiry performs the kind. Evaluation only reminds the host, except that a single
 * comment is resolved at once. Voting counts the ballots.
 */
export function autoActionFor(state: GameState, action: AwaitedAction): 'autoAct' | null {
  if (action.kind === 'evaluation' && !singleComment(state)) return null;
  return awaitedActions(state).some(
    (item) => item.kind === action.kind && item.playerId === action.playerId,
  )
    ? 'autoAct'
    : null;
}

/** Adds a paused interval onto every running clock so deadlines keep their remainder. */
export function shiftClocks(state: GameState, pausedMs: number): void {
  if (pausedMs <= 0) return;
  state.turnStartedAt += pausedMs;
  state.phaseStartedAt += pausedMs;
  state.awaitStartedAt += pausedMs;
  if (state.attackStartedAt !== null) state.attackStartedAt += pausedMs;
  if (state.choiceWindowStartedAt !== null) state.choiceWindowStartedAt += pausedMs;
  if (state.keyboardWindowStartedAt !== null) state.keyboardWindowStartedAt += pausedMs;
  if (state.drawDecision) state.drawDecision.startedAt += pausedMs;
  if (state.pin) state.pin.startedAt += pausedMs;
  if (state.vote) state.vote.stageStartedAt += pausedMs;
  for (const incident of Object.values(state.sonYorum)) {
    incident.openedAt += pausedMs;
    incident.graceUntil += pausedMs;
  }
}
