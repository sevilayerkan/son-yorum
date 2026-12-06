import type { GameCommand } from './commands.js';
import { validateCommand } from './reducer.js';
import type {
  GameSettings,
  Phase,
  PlayerStatus,
  RoundResult,
  SpecialEffectId,
  GameState,
} from './types.js';

export type SelectionStatus = 'pending' | 'locked' | 'passed';

export interface PublicPlayerView {
  id: string;
  nickname: string;
  status: PlayerStatus;
  rank: number | null;
  handCount: number;
  hasActedSpecial: boolean;
  selectionStatus: SelectionStatus | null;
}

export interface RevealedEntryView {
  playerId: string;
  cards: { instanceId: string; contentId: string }[];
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
  revealedEntries: RevealedEntryView[];
  lastRoundResult: RoundResult | null;
  rankings: string[];
  settings: GameSettings;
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
  | 'selectComment'
  | 'lockComment'
  | 'passComment'
  | 'chooseWinner'
  | 'skipWinner'
  | 'nextRound';

export interface PrivateGameView {
  playerId: string;
  hand: HandCardView[];
  selectedInstanceIds: string[];
  voluntaryDrawUsed: boolean;
  allowedActions: AllowedAction[];
}

function selectionStatus(state: GameState, playerId: string): SelectionStatus | null {
  if (state.phase !== 'COMMENT_SELECTION') return null;
  const selection = state.selections[playerId];
  if (selection === undefined) return null;
  if (selection.passed) return 'passed';
  return selection.locked ? 'locked' : 'pending';
}

/** Everything every client may see. Never contains hand contents or unrevealed selections. */
export function toPublicView(state: GameState): PublicGameView {
  const tweet = state.currentTweetId === null ? undefined : state.tweets[state.currentTweetId];
  const revealedEntries: RevealedEntryView[] =
    state.phase === 'DISCUSSION'
      ? Object.entries(state.table).map(([playerId, instanceIds]) => ({
          playerId,
          cards: instanceIds.map((instanceId) => ({
            instanceId,
            contentId: state.cards[instanceId]?.contentId ?? '',
          })),
        }))
      : [];
  return {
    version: state.version,
    phase: state.phase,
    round: state.round,
    direction: state.direction,
    ownerId: state.ownerId,
    tweetContentId: tweet?.contentId ?? null,
    currentPlayerId: state.phase === 'SPECIAL_TURNS' ? state.specialTurn.currentPlayerId : null,
    players: state.seatOrder.flatMap((id) => {
      const player = state.players[id];
      if (player === undefined) return [];
      return [
        {
          id,
          nickname: player.nickname,
          status: player.status,
          rank: player.rank,
          handCount: state.hands[id]?.length ?? 0,
          hasActedSpecial:
            state.phase === 'SPECIAL_TURNS' && state.specialTurn.actedPlayerIds.includes(id),
          selectionStatus: selectionStatus(state, id),
        },
      ];
    }),
    drawPileCount: state.drawPile.length,
    discardPileCount: state.discardPile.length,
    revealedEntries,
    lastRoundResult: state.lastRoundResult,
    rankings: [...state.rankings],
    settings: state.settings,
  };
}

function canRun(state: GameState, command: GameCommand): boolean {
  return validateCommand(state, command) === undefined;
}

function allowedActions(state: GameState, playerId: string): AllowedAction[] {
  const actions: AllowedAction[] = [];
  const simple = [
    'passSpecial',
    'drawCard',
    'lockComment',
    'passComment',
    'skipWinner',
    'nextRound',
  ] as const;
  for (const type of simple) {
    if (canRun(state, { type, actorId: playerId })) actions.push(type);
  }
  const selection = state.selections[playerId];
  if (
    state.phase === 'COMMENT_SELECTION' &&
    state.players[playerId]?.status === 'active' &&
    selection !== undefined &&
    !selection.locked &&
    !selection.passed
  ) {
    actions.push('selectComment');
  }
  if (state.phase === 'DISCUSSION' && state.ownerId === playerId) {
    actions.push('chooseWinner');
  }
  return actions;
}

/** What a single player may see on top of the public view: only their own cards. */
export function toPrivateView(state: GameState, playerId: string): PrivateGameView {
  const hand = state.hands[playerId] ?? [];
  return {
    playerId,
    hand: hand.flatMap((instanceId) => {
      const card = state.cards[instanceId];
      if (card === undefined) return [];
      const view: HandCardView = {
        instanceId,
        contentId: card.contentId,
        kind: card.kind,
      };
      if (card.effectId !== undefined) view.effectId = card.effectId;
      return [view];
    }),
    selectedInstanceIds: [...(state.selections[playerId]?.instanceIds ?? [])],
    voluntaryDrawUsed: state.voluntaryDrawUsedBy.includes(playerId),
    allowedActions: allowedActions(state, playerId),
  };
}
