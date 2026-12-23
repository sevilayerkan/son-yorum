import type { AwaitKind, Phase, SpecialEffectId, StatusEffectType, VoteResult } from './types.js';

export type DrawReason =
  'voluntary' | 'exchange' | 'replacement' | 'attack' | 'edit' | 'lastCallPenalty' | 'falseReport';

export interface RevealedCard {
  instanceId: string;
  contentId: string;
}

export interface RevealedEntry {
  playerId: string;
  cards: RevealedCard[];
  keyboardText: string | null;
  flood: boolean;
  pinned: boolean;
}

/** Owner-only feed. These never carry the content of hidden cards. */
export type GameEvent =
  | { type: 'gameStarted'; playerIds: string[] }
  | { type: 'roundStarted'; round: number; tweetContentId: string; starterId: string }
  | { type: 'phaseChanged'; phase: Phase }
  | { type: 'turnChanged'; playerId: string }
  | { type: 'specialPassed'; playerId: string }
  | { type: 'notePassed'; playerId: string }
  | { type: 'cardsDrawn'; playerId: string; count: number; reason: DrawReason }
  | { type: 'drawShortfall'; playerId: string; requested: number; drawn: number }
  | { type: 'discardReshuffled'; count: number }
  | { type: 'tweetDeckReshuffled'; count: number }
  | { type: 'specialExchanged'; playerId: string }
  | {
      type: 'specialPlayed';
      playerId: string;
      effectId: SpecialEffectId;
      viaRetweet: boolean;
      targetId: string | null;
    }
  | { type: 'attackChanged'; initiatorId: string; targetId: string; total: number }
  | { type: 'attackAccepted'; playerId: string; total: number }
  | { type: 'attackShielded'; playerId: string }
  | { type: 'statusApplied'; status: StatusEffectType; playerId: string; round: number }
  | { type: 'handsSwapped'; playerId: string; targetId: string }
  | { type: 'randomCardsSwapped'; playerId: string; targetId: string }
  | { type: 'cardGiven'; fromId: string; toId: string }
  | { type: 'cardsEdited'; playerId: string; count: number }
  | { type: 'tweetChanged'; tweetContentId: string }
  | { type: 'directionChanged'; direction: 1 | -1 }
  | { type: 'commentLocked'; playerId: string }
  | { type: 'commentPassed'; playerId: string }
  | { type: 'commentsRevealed'; entries: RevealedEntry[] }
  | { type: 'commentReplaced'; playerId: string; entry: RevealedEntry }
  | { type: 'noteKept'; playerId: string }
  | {
      type: 'winnerChosen';
      winnerId: string;
      /** Absent on older events, which were host picks. */
      via?: 'host' | 'vote' | 'tieBreak' | 'auto';
    }
  | { type: 'votingOpened'; round: number }
  /** Carries only the running count. Never a voter's choice. */
  | { type: 'voteCast'; votedCount: number }
  | { type: 'votingClosed'; result: VoteResult }
  | { type: 'voteTied'; tiedIds: string[] }
  | { type: 'noWinner' }
  | { type: 'pinDiscarded'; playerId: string }
  | { type: 'lastCalled'; playerId: string }
  | { type: 'lastReported'; reporterId: string; targetId: string; correct: boolean }
  | { type: 'playerFinished'; playerId: string; rank: number }
  | { type: 'placedByCards'; playerId: string; rank: number; handCount: number }
  | { type: 'gameFinished'; rankings: string[] }
  | { type: 'joinQueued'; playerId: string; nickname: string }
  | { type: 'playerJoined'; playerId: string }
  | { type: 'playerLeft'; playerId: string }
  | { type: 'ownerChanged'; ownerId: string }
  | { type: 'autoActed'; playerId: string; kind: AwaitKind }
  | { type: 'cardsMinted'; count: number }
  | { type: 'sonYorumOpened'; playerId: string };
