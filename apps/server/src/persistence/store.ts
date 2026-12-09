import type { GameEvent } from '@son-yorum/engine';
import type pg from 'pg';
import type { CommandReceipt, RoomSnapshot } from '../rooms/types.js';

export interface StoredEvent {
  type: string;
  payload: unknown;
}

export interface LoadedRoom {
  room: RoomSnapshot;
  emptySince: number | null;
}

export class VersionConflictError extends Error {
  constructor() {
    super('Room version conflict');
  }
}

export class RoomStore {
  constructor(private readonly pool: pg.Pool) {}

  /** Returns false when the code is already taken. */
  async insert(room: RoomSnapshot): Promise<boolean> {
    const result = await this.pool.query(
      `INSERT INTO rooms (id, code, version, snapshot) VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO NOTHING`,
      [room.id, room.code, room.version, JSON.stringify(room)],
    );
    return result.rowCount === 1;
  }

  async findByCode(code: string): Promise<RoomSnapshot | null> {
    const result = await this.pool.query<{ snapshot: RoomSnapshot }>(
      'SELECT snapshot FROM rooms WHERE code = $1',
      [code],
    );
    return result.rows[0]?.snapshot ?? null;
  }

  /** Loads the persisted pause marker together with the private room snapshot. */
  async loadByCode(code: string): Promise<LoadedRoom | null> {
    const result = await this.pool.query<{
      snapshot: RoomSnapshot;
      empty_since: Date | null;
    }>('SELECT snapshot, empty_since FROM rooms WHERE code = $1', [code]);
    const row = result.rows[0];
    if (row === undefined) return null;
    return { room: row.snapshot, emptySince: row.empty_since?.getTime() ?? null };
  }

  /**
   * Writes the new snapshot, its public events and the command receipt atomically. Fails with
   * VersionConflictError when another writer got there first.
   */
  async save(
    room: RoomSnapshot,
    previousVersion: number,
    events: StoredEvent[],
    receipt: { commandId: string; result: CommandReceipt } | null,
  ): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        `UPDATE rooms SET snapshot = $1, version = $2, updated_at = now()
         WHERE id = $3 AND version = $4`,
        [JSON.stringify(room), room.version, room.id, previousVersion],
      );
      if (updated.rowCount !== 1) throw new VersionConflictError();
      for (const event of events) {
        await client.query(
          'INSERT INTO room_events (room_id, version, type, payload) VALUES ($1, $2, $3, $4)',
          [room.id, room.version, event.type, JSON.stringify(event.payload)],
        );
      }
      if (receipt) {
        await client.query(
          'INSERT INTO command_receipts (room_id, command_id, result) VALUES ($1, $2, $3)',
          [room.id, receipt.commandId, JSON.stringify(receipt.result)],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async findReceipt(roomId: string, commandId: string): Promise<CommandReceipt | null> {
    const result = await this.pool.query<{ result: CommandReceipt }>(
      'SELECT result FROM command_receipts WHERE room_id = $1 AND command_id = $2',
      [roomId, commandId],
    );
    return result.rows[0]?.result ?? null;
  }

  async saveReceipt(roomId: string, commandId: string, result: CommandReceipt): Promise<void> {
    await this.pool.query(
      `INSERT INTO command_receipts (room_id, command_id, result) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [roomId, commandId, JSON.stringify(result)],
    );
  }

  async setEmptySince(roomId: string, at: Date | null): Promise<void> {
    await this.pool.query('UPDATE rooms SET empty_since = $1 WHERE id = $2', [at, roomId]);
  }

  /** Marks every room as empty from now on, e.g. after a restart when nobody is connected. */
  async markAllEmpty(at: Date): Promise<void> {
    await this.pool.query('UPDATE rooms SET empty_since = $1 WHERE empty_since IS NULL', [at]);
  }

  async deleteRoom(roomId: string): Promise<void> {
    await this.pool.query('DELETE FROM rooms WHERE id = $1', [roomId]);
  }

  /** Deletes rooms nobody has been connected to since before `cutoff`; returns their ids. */
  async deleteEmptySince(cutoff: Date): Promise<string[]> {
    const result = await this.pool.query<{ id: string }>(
      'DELETE FROM rooms WHERE empty_since IS NOT NULL AND empty_since < $1 RETURNING id',
      [cutoff],
    );
    return result.rows.map((row) => row.id);
  }

  async countEvents(roomId: string): Promise<number> {
    const result = await this.pool.query<{ count: string }>(
      'SELECT count(*) FROM room_events WHERE room_id = $1',
      [roomId],
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  /** Newest events first in the query, returned oldest-first. Host resume only. */
  async recentEvents(roomId: string, limit: number): Promise<GameEvent[]> {
    const result = await this.pool.query<{ payload: unknown }>(
      'SELECT payload FROM room_events WHERE room_id = $1 ORDER BY id DESC LIMIT $2',
      [roomId, limit],
    );
    const events: GameEvent[] = [];
    for (const row of result.rows.reverse()) {
      const event = hostedEvent(row.payload);
      if (event !== null) events.push(event);
    }
    return events;
  }
}

/** Drops keyboard drafts before a stored reveal is shown again. */
function hostedEvent(payload: unknown): GameEvent | null {
  const value = typeof payload === 'string' ? readJson(payload) : payload;
  if (value === null || typeof value !== 'object' || !('type' in value)) return null;
  const event = value as GameEvent;
  if (event.type !== 'commentsRevealed') return event;
  return {
    ...event,
    entries: event.entries.map((entry) => ({ ...entry, keyboardText: null })),
  };
}

function readJson(payload: string): unknown {
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return null;
  }
}
