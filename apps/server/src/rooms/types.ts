import type { EvaluationMode, GameState, TimerSettings } from '@son-yorum/engine';
import type {
  BotDifficulty,
  BotSpeed,
  MemberRole,
  RoomStatus,
  DeckLanguage,
} from '@son-yorum/shared';

export interface Member {
  id: string;
  nickname: string;
  joinOrder: number;
  role: MemberRole;
  /** SHA-256 of the reconnect token; the token itself is never stored. */
  tokenHash: string;
  /** Present for a rule-based bot. Bots have no socket and cannot own the room. */
  bot?: { difficulty: BotDifficulty; speed: BotSpeed };
}

/**
 * Full server-side room state, persisted as a JSONB snapshot. Never sent to clients as is.
 * `schemaVersion` is absent on rows saved before the stamp. That absence means legacy 0.
 */
export interface RoomSnapshot {
  schemaVersion?: number;
  id: string;
  code: string;
  version: number;
  ownerId: string;
  /** Absent on older rows. Those rooms are multiplayer. */
  mode?: 'multiplayer' | 'single';
  /**
   * `evaluationMode` is absent on older rows, which means host selection.
   * `startingComments` is absent until the host changes it, which means the default.
   */
  settings: {
    timers: TimerSettings;
    evaluationMode?: EvaluationMode;
    startingComments?: number;
    /** Absent on older rows, which means the Turkish deck. */
    deckLanguage?: DeckLanguage;
    /** Absent on older rows, which means the normal comment deck. */
    capsOnly?: boolean;
  };
  members: Member[];
  nextJoinOrder: number;
  game: GameState | null;
  createdAt: number;
  /** When the host stopped the running game. Absent on older rows and while play runs. */
  hostPausedAt?: number;
}

export function roomStatus(room: RoomSnapshot): RoomStatus {
  if (room.game === null) return 'lobby';
  return room.game.phase === 'FINISHED' ? 'finished' : 'playing';
}

export interface CommandReceipt {
  ok: boolean;
  version: number;
  errorCode?: string;
}
