import { inspectRoomSnapshot } from '@son-yorum/engine';
import type { RoomSnapshot } from './types.js';

export class UnsupportedSnapshotError extends Error {
  constructor(readonly reason: 'unsupported' | 'incompatible' | 'malformed') {
    super('Room snapshot cannot be loaded');
  }
}

/** Accepts a turn-engine room. A rejected blob is left untouched in the database. */
export function playableSnapshot(raw: RoomSnapshot): RoomSnapshot {
  const verdict = inspectRoomSnapshot(raw);
  if (!verdict.ok) throw new UnsupportedSnapshotError(verdict.reason);
  return raw;
}
