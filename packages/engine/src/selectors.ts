import { effectOf, handOf, isComment } from './deck.js';
import { evaluationModeOf, isPaused, isVoter, validTarget } from './flow.js';
import { awaitedActions, revealedCount } from './lifecycle.js';
import { hasSubmission, isActive, isShadowed, owesComment } from './players.js';
import { copiedEffect, hasLegalTarget, needsTarget } from './play.js';
import type {
  ChoiceKind,
  EvaluationMode,
  GameState,
  SpecialEffectId,
  StatusEffectType,
  VoteResult,
  VoteStage,
} from './types.js';

export interface HandCardView {
  instanceId: string;
  contentId: string;
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
}

export type AllowedAction =
  | 'playComment'
  | 'playSpecial'
  | 'drawCard'
  | 'keepDrawn'
  | 'playDrawn'
  | 'cancelChoice'
  | 'confirmChoice'
  | 'submitKeyboard'
  | 'respondAttack'
  | 'callLast'
  | 'reportLast'
  | 'chooseWinner'
  | 'castVote'
  | 'pinDiscard';

export type SelectionStatus = 'pending' | 'locked' | 'passed';

export interface PublicPlayerView {
  id: string;
  nickname: string;
  status: GameState['players'][string]['status'];
  rank: number | null;
  handCount: number;
  selectionStatus: SelectionStatus | null;
  lastCall: 'called' | 'notCalled' | null;
  /** `cards` is a single-player place from the cards still held. */
  placement: 'finish' | 'cards' | null;
}

export interface PublicAttack {
  initiatorId: string;
  targetId: string;
  total: number;
  latestAttack: 'attack_two' | 'attack_four';
}

interface RevealedCardView {
  instanceId: string;
  contentId: string;
}

export interface RevealedCommentEntry {
  playerId: string;
  cards: RevealedCardView[];
  keyboardText: string | null;
  keyboardId: string | null;
  flood: boolean;
  pinned: boolean;
}

export interface PublicChoice {
  playerId: string;
  effect: SpecialEffectId;
  kind: ChoiceKind | 'keyboard';
}

export interface PublicStatus {
  playerId: string;
  type: StatusEffectType;
}

/** Public voting state. During voting only the number of voters is shown. */
export interface PublicVote {
  stage: VoteStage;
  votedCount: number;
  /** Tied candidates the host may pick from. Empty outside a tie-break. */
  tiedIds: string[];
}

export interface PublicGameView {
  version: number;
  phase: GameState['phase'];
  phaseSeq: number;
  round: number;
  direction: 1 | -1;
  ownerId: string;
  players: PublicPlayerView[];
  currentPlayerId: string | null;
  drawPileCount: number;
  discardPileCount: number;
  lastEffect: SpecialEffectId | null;
  retweetMemory: SpecialEffectId | null;
  pendingAttack: PublicAttack | null;
  revealedEntries: RevealedCommentEntry[];
  noteTargetId: string | null;
  pendingPinPlayerId: string | null;
  statuses: PublicStatus[];
  awaiting: { playerId: string; kind: string }[];
  awaitStartedAt: number;
  settings: GameState['settings'];
  rankings: string[];
  tweetContentId: string | null;
  lastRoundResult: { winnerId: string; commentInstanceId: string } | null;
  openChoice: PublicChoice | null;
  /** Players the current chooser may target. Empty when nobody is choosing. */
  legalTargetIds: string[];
  evaluationMode: EvaluationMode;
  vote: PublicVote | null;
  /** Per-comment totals of the latest closed vote. Never who voted for what. */
  lastVote: VoteResult | null;
}

export interface OwnSubmission {
  commentContentIds: string[];
  keyboardText: string | null;
  flood: boolean;
  pinned: boolean;
}

export interface PrivateGameView {
  hand: HandCardView[];
  selection: {
    commentIds: string[];
    keyboard: { instanceId: string; text: string } | null;
    floodId: string | null;
    pinId: string | null;
  } | null;
  submission: OwnSubmission | null;
  categoryCounts: { comments: number; specials: number };
  playableSpecialIds: string[];
  allowedActions: AllowedAction[];
  /** This player's own ballot while voting is open. */
  myVote: string | null;
}

function cardView(state: GameState, instanceId: string): HandCardView {
  const card = state.cards[instanceId];
  return {
    instanceId,
    contentId: card?.contentId ?? instanceId,
    kind: card?.kind ?? 'comment',
    ...(card?.effectId === undefined ? {} : { effectId: card.effectId }),
  };
}

function lastCallOf(state: GameState, playerId: string): 'called' | 'notCalled' | null {
  const incident = state.sonYorum[playerId];
  if (incident === undefined) return null;
  return incident.status === 'called' ? 'called' : 'notCalled';
}

function selectionOf(state: GameState, playerId: string): SelectionStatus | null {
  if (hasSubmission(state, playerId)) return 'locked';
  if (state.excused.includes(playerId)) return 'passed';
  if (state.phase === 'TURN' && owesComment(state, playerId)) return 'pending';
  return null;
}

function currentPlayerId(state: GameState): string | null {
  if (state.pendingAttack) return state.pendingAttack.targetId;
  if (state.choice) return state.choice.playerId;
  if (state.keyboard) return state.keyboard.playerId;
  if (state.drawDecision) return state.drawDecision.playerId;
  if (state.pin) return state.pin.playerId;
  return state.turnPlayerId;
}

export function toPublicView(state: GameState, connectedIds?: ReadonlySet<string>): PublicGameView {
  const statuses: PublicStatus[] = [];
  for (const playerId of state.blocks) statuses.push({ playerId, type: 'blocked' });
  for (const playerId of state.shadowBanned) statuses.push({ playerId, type: 'shadowBanned' });
  for (const playerId of state.verified) statuses.push({ playerId, type: 'verified' });
  const revealed = state.phase === 'EVALUATION';
  return {
    version: state.version,
    phase: state.phase,
    phaseSeq: state.phaseSeq,
    round: state.round,
    direction: state.direction,
    ownerId: state.ownerId,
    players: state.seatOrder.map((id) => {
      const player = state.players[id];
      return {
        id,
        nickname: player?.nickname ?? id,
        status: player?.status ?? 'left',
        rank: player?.rank ?? null,
        handCount: handOf(state, id).length,
        selectionStatus: selectionOf(state, id),
        lastCall: lastCallOf(state, id),
        placement:
          player?.placement === 'cards'
            ? 'cards'
            : player?.placement === 'finish' || typeof player?.rank === 'number'
              ? 'finish'
              : null,
      };
    }),
    currentPlayerId: currentPlayerId(state),
    drawPileCount: state.drawPile.length,
    discardPileCount: state.discardPile.length,
    lastEffect: state.lastPlayedEffect,
    retweetMemory: state.retweetMemory,
    pendingAttack: state.pendingAttack
      ? {
          initiatorId: state.pendingAttack.initiatorId,
          targetId: state.pendingAttack.targetId,
          total: state.pendingAttack.total,
          latestAttack: state.pendingAttack.latestAttack,
        }
      : null,
    revealedEntries: revealed
      ? Object.entries(state.submissions).map(([playerId, submission]) => ({
          playerId,
          cards: submission.commentIds.map((instanceId) => ({
            instanceId,
            contentId: state.cards[instanceId]?.contentId ?? instanceId,
          })),
          keyboardText: submission.keyboardText,
          keyboardId: submission.keyboardText === null ? null : (submission.supportIds[0] ?? null),
          flood: submission.flood,
          pinned: submission.pinned,
        }))
      : [],
    noteTargetId: null,
    pendingPinPlayerId: state.pin?.playerId ?? null,
    statuses,
    awaiting: awaitedActions(state).map((action) => ({
      playerId: action.playerId,
      kind: action.kind,
    })),
    awaitStartedAt: state.awaitStartedAt,
    settings: state.settings,
    rankings: [...state.rankings],
    tweetContentId:
      state.currentTweetId === null
        ? null
        : (state.tweets[state.currentTweetId]?.contentId ?? null),
    lastRoundResult: state.lastRoundResult,
    openChoice: state.keyboard
      ? { playerId: state.keyboard.playerId, effect: 'keyboard', kind: 'keyboard' }
      : state.choice
        ? { playerId: state.choice.playerId, effect: state.choice.effect, kind: state.choice.kind }
        : null,
    legalTargetIds: legalTargetIds(state, connectedIds),
    evaluationMode: evaluationModeOf(state),
    vote: state.vote
      ? {
          stage: state.vote.stage,
          votedCount: Object.keys(state.vote.ballots).length,
          tiedIds: [...state.vote.tiedIds],
        }
      : null,
    lastVote: state.lastVote ?? null,
  };
}

function playableSpecials(
  state: GameState,
  playerId: string,
  connectedIds?: ReadonlySet<string>,
): string[] {
  const hand = handOf(state, playerId);
  const attack = state.pendingAttack;
  if (attack?.targetId === playerId) {
    return hand.filter((id) => {
      const effect = effectOf(state, id);
      return (
        effect === 'shield' ||
        effect === 'verified' ||
        effect === 'attack_two' ||
        effect === 'attack_four' ||
        effect === 'retweet'
      );
    });
  }
  if (
    state.phase !== 'TURN' ||
    state.turnPlayerId !== playerId ||
    attack ||
    state.choice ||
    state.keyboard
  ) {
    return [];
  }
  const lastCard = hand.length === 1;
  const context = connectedIds === undefined ? { now: 0 } : { now: 0, connectedIds };
  // A non-last targeted special with nobody to target would open an empty chooser.
  const targetless = (effect: SpecialEffectId | null): boolean =>
    !lastCard &&
    effect !== null &&
    needsTarget(effect) &&
    !hasLegalTarget(state, playerId, effect, context);
  // Linç Savar is a reaction. Outside an attack it is playable only as the last card.
  const reactionOnly = (effect: SpecialEffectId | null): boolean =>
    effect === 'shield' && !lastCard;
  if (state.drawDecision && state.drawDecision.playerId === playerId) {
    const effect = effectOf(state, state.drawDecision.instanceId);
    if (effect === null) return [];
    const resolved = effect === 'retweet' ? copiedEffect(state, false) : effect;
    return targetless(resolved) || reactionOnly(resolved) ? [] : [state.drawDecision.instanceId];
  }
  if (isShadowed(state, playerId)) {
    // Gölge ban allows Linç Savar, so it can still finish the hand as the last card.
    return lastCard ? hand.filter((id) => effectOf(state, id) === 'shield') : [];
  }
  const comments = hand.filter((id) => isComment(state, id)).length;
  return hand.filter((id) => {
    const effect = effectOf(state, id);
    if (effect === null) return false;
    const resolved = effect === 'retweet' ? copiedEffect(state, false) : effect;
    if (effect === 'retweet' && resolved === null) return lastCard;
    if (resolved === 'flood') return comments >= 2;
    if (resolved === 'pin') return comments >= 1;
    if (resolved === 'verified' && state.verified.includes(playerId)) return false;
    if (targetless(resolved) || reactionOnly(resolved)) return false;
    return true;
  });
}

/** Omitted connections count as online, as in the public view. */
export function toPrivateView(
  state: GameState,
  playerId: string,
  connectedIds?: ReadonlySet<string>,
): PrivateGameView {
  const hand = handOf(state, playerId).map((id) => cardView(state, id));
  const playable = playableSpecials(state, playerId, connectedIds);
  const submission = state.submissions[playerId];
  const actions = allowed(state, playerId, playable, connectedIds);
  return {
    hand,
    selection:
      state.keyboard?.playerId === playerId
        ? {
            commentIds: [],
            keyboard: { instanceId: state.keyboard.instanceId, text: state.keyboard.text },
            floodId: null,
            pinId: null,
          }
        : null,
    submission:
      submission === undefined
        ? null
        : {
            commentContentIds: submission.commentIds.map((id) => state.cards[id]?.contentId ?? id),
            keyboardText: submission.keyboardText,
            flood: submission.flood,
            pinned: submission.pinned,
          },
    categoryCounts: {
      comments: hand.filter((card) => card.kind === 'comment').length,
      specials: hand.filter((card) => card.kind === 'special').length,
    },
    playableSpecialIds: playable,
    allowedActions: actions,
    myVote: state.vote?.ballots[playerId] ?? null,
  };
}

function allowed(
  state: GameState,
  playerId: string,
  playable: string[],
  connectedIds?: ReadonlySet<string>,
): AllowedAction[] {
  const actions: AllowedAction[] = [];
  const vote = state.vote ?? null;
  if (
    state.phase === 'EVALUATION' &&
    playerId === state.ownerId &&
    vote?.stage !== 'voting' &&
    !(vote === null && revealedCount(state) === 1)
  ) {
    actions.push('chooseWinner');
  }
  const context = connectedIds === undefined ? { now: 0 } : { now: 0, connectedIds };
  if (
    state.phase === 'EVALUATION' &&
    vote?.stage === 'voting' &&
    isVoter(state, playerId, context) &&
    !Object.hasOwn(vote.ballots, playerId) &&
    !isPaused(state, context)
  ) {
    actions.push('castVote');
  }
  if (state.pin?.playerId === playerId) actions.push('pinDiscard');
  const incident = state.sonYorum[playerId];
  if (incident && incident.status !== 'called' && isActive(state, playerId))
    actions.push('callLast');
  if (
    isActive(state, playerId) &&
    Object.values(state.sonYorum).some((item) => item.status === 'reportable')
  ) {
    actions.push('reportLast');
  }
  if (state.pendingAttack?.targetId === playerId) {
    actions.push('respondAttack');
    if (playable.length > 0) actions.push('playSpecial');
    return actions;
  }
  if (state.choice?.playerId === playerId) {
    actions.push('confirmChoice', 'cancelChoice');
    return actions;
  }
  if (state.keyboard?.playerId === playerId) {
    actions.push('submitKeyboard', 'cancelChoice');
    return actions;
  }
  if (state.drawDecision?.playerId === playerId) {
    actions.push('keepDrawn', 'playDrawn');
    return actions;
  }
  if (
    state.phase === 'TURN' &&
    state.turnPlayerId === playerId &&
    isActive(state, playerId) &&
    !hasSubmission(state, playerId) &&
    state.pendingAttack === null
  ) {
    actions.push('drawCard', 'playComment');
    if (playable.length > 0) actions.push('playSpecial');
    if (
      handOf(state, playerId).some(
        (id) =>
          effectOf(state, id) === 'keyboard' ||
          (effectOf(state, id) === 'retweet' && state.retweetMemory === 'keyboard'),
      )
    ) {
      actions.push('submitKeyboard');
    }
  }
  return actions;
}

/** Targets the open chooser may legally pick. Omitted connections count as online. */
function legalTargetIds(state: GameState, connectedIds?: ReadonlySet<string>): string[] {
  const context = connectedIds === undefined ? { now: 0 } : { now: 0, connectedIds };
  const choice = state.choice;
  if (choice?.kind === 'target' || choice?.kind === 'unfollow') {
    return state.seatOrder.filter(
      (id) => validTarget(state, choice.playerId, id, choice.effect, context) === 'ok',
    );
  }
  const attack = state.pendingAttack;
  if (attack === null) return [];
  return state.seatOrder.filter(
    (id) => validTarget(state, attack.targetId, id, attack.latestAttack, context) === 'ok',
  );
}
