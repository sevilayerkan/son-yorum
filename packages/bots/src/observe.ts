import {
  toPrivateView,
  toPublicView,
  type AllowedAction,
  type GameState,
  type PublicAttack,
  type PublicChoice,
  type SelectionStatus,
  type SpecialEffectId,
} from '@son-yorum/engine';

export interface BotContent {
  textOf(contentId: string): { text: string; tags: readonly string[] } | null;
  comments: readonly { text: string; tags: readonly string[] }[];
}

export interface BotCard {
  instanceId: string;
  contentId: string;
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
  text: string;
  tags: string[];
}

export interface BotPlayer {
  id: string;
  nickname: string;
  status: 'active' | 'finished' | 'left';
  rank: number | null;
  handCount: number;
  selectionStatus: SelectionStatus | null;
  lastCall: 'called' | 'notCalled' | null;
  placement: 'finish' | 'cards' | null;
  verified: boolean;
  blocked: boolean;
  shadowBanned: boolean;
}

export interface BotObservation {
  selfId: string;
  version: number;
  phase: GameState['phase'];
  direction: 1 | -1;
  hand: BotCard[];
  allowedActions: AllowedAction[];
  playableSpecialIds: string[];
  players: BotPlayer[];
  currentPlayerId: string | null;
  drawPileCount: number;
  discardPileCount: number;
  lastEffect: SpecialEffectId | null;
  retweetMemory: SpecialEffectId | null;
  pendingAttack: PublicAttack | null;
  revealed: {
    playerId: string;
    texts: string[];
    commentInstanceIds: string[];
    keyboardText: string | null;
  }[];
  legalTargetIds: string[];
  openChoice: PublicChoice | null;
  /** The bot's own unconfirmed card, when a choice is open. */
  openCardId: string | null;
  pendingPinPlayerId: string | null;
  tweet: { text: string; tags: string[] } | null;
  ownDraft: string | null;
  drawnCardId: string | null;
  catalogComments: { text: string; tags: string[] }[];
  reportableIds: string[];
}

function cardOf(
  content: BotContent,
  card: {
    instanceId: string;
    contentId: string;
    kind: 'comment' | 'special';
    effectId?: SpecialEffectId;
  },
): BotCard {
  const found = content.textOf(card.contentId);
  return {
    instanceId: card.instanceId,
    contentId: card.contentId,
    kind: card.kind,
    ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
    text: found?.text ?? '',
    tags: [...(found?.tags ?? [])],
  };
}

/**
 * Public table plus this bot's own hand and actions.
 * Other hands, the deck order, unrevealed submissions and other drafts are omitted.
 */
export function observeBot(
  state: GameState,
  botId: string,
  content: BotContent,
  connectedIds?: ReadonlySet<string>,
): BotObservation {
  const pub = toPublicView(state, connectedIds);
  const mine = toPrivateView(state, botId);
  const verified = new Set(
    pub.statuses.filter((status) => status.type === 'verified').map((status) => status.playerId),
  );
  const blocked = new Set(
    pub.statuses.filter((status) => status.type === 'blocked').map((status) => status.playerId),
  );
  const shadowed = new Set(
    pub.statuses
      .filter((status) => status.type === 'shadowBanned')
      .map((status) => status.playerId),
  );
  const grace = new Set(
    pub.awaiting.filter((item) => item.kind === 'sonYorum').map((item) => item.playerId),
  );
  const tweetContent = pub.tweetContentId === null ? null : content.textOf(pub.tweetContentId);
  const ownChoice = state.choice?.playerId === botId ? state.choice : null;
  const ownKeyboard = state.keyboard?.playerId === botId ? state.keyboard : null;
  const ownDraw = state.drawDecision?.playerId === botId ? state.drawDecision : null;
  return {
    selfId: botId,
    version: pub.version,
    phase: pub.phase,
    direction: pub.direction,
    hand: mine.hand.map((card) => cardOf(content, card)),
    allowedActions: [...mine.allowedActions],
    playableSpecialIds: [...mine.playableSpecialIds],
    players: pub.players.map((player) => ({
      id: player.id,
      nickname: player.nickname,
      status: player.status,
      rank: player.rank,
      handCount: player.handCount,
      selectionStatus: player.selectionStatus,
      lastCall: player.lastCall,
      placement: player.placement,
      verified: verified.has(player.id),
      blocked: blocked.has(player.id),
      shadowBanned: shadowed.has(player.id),
    })),
    currentPlayerId: pub.currentPlayerId,
    drawPileCount: pub.drawPileCount,
    discardPileCount: pub.discardPileCount,
    lastEffect: pub.lastEffect,
    retweetMemory: pub.retweetMemory,
    pendingAttack: pub.pendingAttack,
    revealed: pub.revealedEntries.map((entry) => ({
      playerId: entry.playerId,
      texts: entry.cards.map((card) => content.textOf(card.contentId)?.text ?? ''),
      commentInstanceIds: entry.cards.map((card) => card.instanceId),
      keyboardText: entry.keyboardText,
    })),
    legalTargetIds: [...pub.legalTargetIds],
    openChoice: pub.openChoice,
    openCardId: ownChoice?.instanceId ?? ownKeyboard?.instanceId ?? null,
    pendingPinPlayerId: pub.pendingPinPlayerId,
    tweet: tweetContent === null ? null : { text: tweetContent.text, tags: [...tweetContent.tags] },
    ownDraft: ownKeyboard?.text ?? mine.selection?.keyboard?.text ?? null,
    drawnCardId: ownDraw?.instanceId ?? null,
    catalogComments: content.comments.map((comment) => ({
      text: comment.text,
      tags: [...comment.tags],
    })),
    reportableIds: pub.players
      .filter(
        (player) =>
          player.id !== botId &&
          player.status === 'active' &&
          player.handCount === 1 &&
          player.lastCall === 'notCalled' &&
          !grace.has(player.id),
      )
      .map((player) => player.id),
  };
}
