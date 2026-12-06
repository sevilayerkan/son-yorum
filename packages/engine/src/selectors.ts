import type { GameCommand } from './commands.js';
import { resolvePlayContext } from './effects.js';
import type { RevealedEntry } from './events.js';
import { awaitedActions, type AwaitedAction } from './lifecycle.js';
import { isActive, isParticipant } from './players.js';
import { validateCommand } from './reducer.js';
import { revealedEntry } from './round.js';
import type {
  GameSettings,
  GameState,
  Phase,
  PlayerStatus,
  RoundResult,
  SpecialEffectId,
  StatusEffect,
} from './types.js';

export type SelectionStatus = 'pending' | 'locked' | 'passed';

export interface PublicPlayerView {
  id: string;
  nickname: string;
  status: PlayerStatus;
  rank: number | null;
  handCount: number;
  hasActed: boolean;
  selectionStatus: SelectionStatus | null;
  /** Only set while the player holds exactly one card. */
  lastCall: 'called' | 'notCalled' | null;
}

export interface PublicGameView {
  version: number;
  phase: Phase;
  round: number;
  direction: 1 | -1;
  ownerId: string;
  tweetContentId: string | null;
  currentPlayerId: string | null;
  players: PublicPlayerView[];
  drawPileCount: number;
  discardPileCount: number;
  statuses: StatusEffect[];
  lastEffect: SpecialEffectId | null;
  pendingAttack: { initiatorId: string; targetId: string; total: number } | null;
  revealedEntries: RevealedEntry[];
  noteTargetId: string | null;
  pendingPinPlayerId: string | null;
  lastRoundResult: RoundResult | null;
  rankings: string[];
  settings: GameSettings;
  awaiting: AwaitedAction[];
  awaitStartedAt: number;
  pendingJoins: { id: string; nickname: string }[];
}

export interface HandCardView {
  instanceId: string;
  contentId: string;
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
}

export type AllowedAction =
  | 'passSpecial'
  | 'drawCard'
  | 'exchangeSpecial'
  | 'playSpecial'
  | 'respondAttack'
  | 'selectComment'
  | 'lockComment'
  | 'passComment'
  | 'passNote'
  | 'reselectComment'
  | 'pinDiscard'
  | 'callLast'
  | 'reportLast'
  | 'chooseWinner'
  | 'skipWinner'
  | 'nextRound';

export interface PrivateGameView {
  playerId: string;
  hand: HandCardView[];
  selection: {
    commentIds: string[];
    keyboard: { instanceId: string; text: string } | null;
    floodId: string | null;
    pinId: string | null;
  } | null;
  voluntaryDrawUsed: boolean;
  activeCardUsed: boolean;
  /** Specials that may be played right now (targets are validated on submit). */
  playableSpecialIds: string[];
  allowedActions: AllowedAction[];
}

function selectionStatus(state: GameState, playerId: string): SelectionStatus | null {
  if (state.phase !== 'SPECIAL_TURNS' && state.phase !== 'COMMENT_SELECTION') return null;
  const selection = state.selections[playerId];
  if (selection === undefined) {
    return state.phase === 'SPECIAL_TURNS' && isParticipant(state, playerId) ? 'pending' : null;
  }
  if (selection.passed) return 'passed';
  return selection.locked ? 'locked' : 'pending';
}

const REVEALED_PHASES: ReadonlySet<Phase> = new Set(['NOTE_WINDOW', 'DISCUSSION']);
const TURN_PHASES: ReadonlySet<Phase> = new Set(['NOTE_WINDOW']);

/** Everything every client may see. Never contains hand contents or unrevealed selections. */
export function toPublicView(state: GameState): PublicGameView {
  const tweet = state.currentTweetId === null ? undefined : state.tweets[state.currentTweetId];
  const attack = state.pendingAttack;
  return {
    version: state.version,
    phase: state.phase,
    round: state.round,
    direction: state.direction,
    ownerId: state.ownerId,
    tweetContentId: tweet?.contentId ?? null,
    currentPlayerId: TURN_PHASES.has(state.phase) ? state.turn.currentPlayerId : null,
    players: state.seatOrder.flatMap((id) => {
      const player = state.players[id];
      if (player === undefined) return [];
      const record = state.lastCalls[id];
      return [
        {
          id,
          nickname: player.nickname,
          status: player.status,
          rank: player.rank,
          handCount: state.hands[id]?.length ?? 0,
          hasActed: TURN_PHASES.has(state.phase) && state.turn.actedPlayerIds.includes(id),
          selectionStatus: selectionStatus(state, id),
          lastCall:
            record === undefined ? null : record.status === 'called' ? 'called' : 'notCalled',
        },
      ];
    }),
    drawPileCount: state.drawPile.length,
    discardPileCount: state.discardPile.length,
    statuses: state.statuses.filter((status) => status.round >= state.round),
    lastEffect: state.lastEffect,
    pendingAttack: attack
      ? { initiatorId: attack.initiatorId, targetId: attack.targetId, total: attack.total }
      : null,
    revealedEntries: REVEALED_PHASES.has(state.phase)
      ? Object.entries(state.table).map(([playerId, entry]) =>
          revealedEntry(state, playerId, entry),
        )
      : [],
    noteTargetId: state.noteReselect?.targetId ?? null,
    pendingPinPlayerId: state.pendingPinPlayerId,
    lastRoundResult: state.lastRoundResult,
    rankings: [...state.rankings],
    settings: state.settings,
    awaiting: awaitedActions(state),
    awaitStartedAt: state.awaitStartedAt,
    pendingJoins: state.pendingJoins.map((join) => ({ ...join })),
  };
}

function canRun(state: GameState, command: GameCommand): boolean {
  return validateCommand(state, command) === undefined;
}

function allowedActions(
  state: GameState,
  playerId: string,
  playableSpecialIds: string[],
): AllowedAction[] {
  const actions: AllowedAction[] = [];
  const simple = [
    'passSpecial',
    'drawCard',
    'lockComment',
    'passComment',
    'passNote',
    'callLast',
    'skipWinner',
    'nextRound',
  ] as const;
  for (const type of simple) {
    if (canRun(state, { type, actorId: playerId })) actions.push(type);
  }
  const hand = state.hands[playerId] ?? [];
  const specials = hand.filter((id) => state.cards[id]?.kind === 'special');
  if (
    specials.some((instanceId) =>
      canRun(state, { type: 'exchangeSpecial', actorId: playerId, instanceId }),
    )
  ) {
    actions.push('exchangeSpecial');
  }
  if (playableSpecialIds.length > 0) actions.push('playSpecial');
  if (canRun(state, { type: 'respondAttack', actorId: playerId, action: 'accept' })) {
    actions.push('respondAttack');
  }
  const selection = state.selections[playerId];
  if (
    (state.phase === 'SPECIAL_TURNS' || state.phase === 'COMMENT_SELECTION') &&
    isActive(state, playerId) &&
    selection !== undefined &&
    !selection.locked &&
    !selection.passed
  ) {
    actions.push('selectComment');
  }
  if (state.phase === 'NOTE_WINDOW' && state.noteReselect?.targetId === playerId) {
    actions.push('reselectComment');
  }
  if (state.phase === 'RESOLUTION' && state.pendingPinPlayerId === playerId) {
    actions.push('pinDiscard');
  }
  if (isActive(state, playerId) && state.phase !== 'FINISHED') actions.push('reportLast');
  if (state.phase === 'DISCUSSION' && state.ownerId === playerId) actions.push('chooseWinner');
  return actions;
}

/** What a single player may see on top of the public view: only their own cards. */
export function toPrivateView(state: GameState, playerId: string): PrivateGameView {
  const hand = state.hands[playerId] ?? [];
  const selection = state.selections[playerId];
  const playableSpecialIds = hand.filter(
    (instanceId) =>
      state.cards[instanceId]?.kind === 'special' &&
      !('code' in resolvePlayContext(state, playerId, instanceId)),
  );
  return {
    playerId,
    hand: hand.flatMap((instanceId) => {
      const card = state.cards[instanceId];
      if (card === undefined) return [];
      const view: HandCardView = { instanceId, contentId: card.contentId, kind: card.kind };
      if (card.effectId !== undefined) view.effectId = card.effectId;
      return [view];
    }),
    selection: selection
      ? {
          commentIds: [...selection.commentIds],
          keyboard: selection.keyboard ? { ...selection.keyboard } : null,
          floodId: selection.floodId,
          pinId: selection.pinId,
        }
      : null,
    voluntaryDrawUsed: state.voluntaryDrawUsedBy.includes(playerId),
    activeCardUsed: state.activeCardUsedBy.includes(playerId),
    playableSpecialIds,
    allowedActions: allowedActions(state, playerId, playableSpecialIds),
  };
}
