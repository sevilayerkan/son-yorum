import type { GameEvent } from '@son-yorum/engine';
import type pg from 'pg';
import type { RoomSnapshot } from '../rooms/types.js';

/**
 * Writes that must run on the same database transaction as the authoritative
 * room insert, command commit, or room delete.
 */
export interface AnalyticsPersistence {
  insertRoom(client: pg.PoolClient, room: RoomSnapshot, at: Date): Promise<void>;
  applyCommit(
    client: pg.PoolClient,
    before: RoomSnapshot,
    after: RoomSnapshot,
    events: readonly GameEvent[],
    at: Date,
  ): Promise<void>;
  closeRoom(client: pg.PoolClient, room: RoomSnapshot, at: Date): Promise<void>;
}
