import type { GameState, TimerSettings } from '@son-yorum/engine';
import type { MemberRole, RoomStatus } from '@son-yorum/shared';

export interface Member {
  id: string;
  nickname: string;
  joinOrder: number;
  role: MemberRole;
  /** SHA-256 of the reconnect token; the token itself is never stored. */
  tokenHash: string;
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
  settings: { timers: TimerSettings };
  members: Member[];
  nextJoinOrder: number;
  game: GameState | null;
  createdAt: number;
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
