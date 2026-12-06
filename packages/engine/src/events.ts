import type { Phase } from './types.js';

export type DrawReason = 'voluntary' | 'replacement';

export type GameEvent =
  | { type: 'gameStarted'; playerIds: string[] }
  | { type: 'roundStarted'; round: number; tweetContentId: string; starterId: string }
  | { type: 'phaseChanged'; phase: Phase }
  | { type: 'turnChanged'; playerId: string }
  | { type: 'specialPassed'; playerId: string }
  | { type: 'cardsDrawn'; playerId: string; count: number; reason: DrawReason }
  | { type: 'drawShortfall'; playerId: string; requested: number; drawn: number }
  | { type: 'discardReshuffled'; count: number }
  | { type: 'tweetDeckReshuffled'; count: number }
  | { type: 'commentLocked'; playerId: string }
  | { type: 'commentPassed'; playerId: string }
  | {
      type: 'commentsRevealed';
      entries: { playerId: string; cards: { instanceId: string; contentId: string }[] }[];
    }
  | { type: 'winnerChosen'; winnerId: string }
  | { type: 'noWinner' }
  | { type: 'playerFinished'; playerId: string; rank: number }
  | { type: 'gameFinished'; rankings: string[] };
