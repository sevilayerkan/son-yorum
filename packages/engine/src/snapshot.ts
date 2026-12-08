import { V1_PHASES } from './v1/contract.js';

/**
 * Rooms written by the turn engine. Schema 0 is the retired phase engine and is not loaded.
 * A rejected blob stays in the database untouched.
 */
export const LEGACY_SNAPSHOT_SCHEMA = 0;
export const V1_SNAPSHOT_SCHEMA = 1;
export const ACTIVE_SNAPSHOT_SCHEMA = V1_SNAPSHOT_SCHEMA;

const LEGACY_PHASES = [
  'SPECIAL_TURNS',
  'COMMENT_SELECTION',
  'NOTE_WINDOW',
  'DISCUSSION',
  'RESOLUTION',
  'ROUND_END',
];

export type SnapshotRejectReason = 'unsupported' | 'incompatible' | 'malformed';

export type SnapshotVerdict =
  | { ok: true; schemaVersion: typeof V1_SNAPSHOT_SCHEMA }
  | { ok: false; reason: SnapshotRejectReason };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Does not mutate `raw`. */
export function inspectRoomSnapshot(raw: unknown): SnapshotVerdict {
  if (!isRecord(raw)) return { ok: false, reason: 'malformed' };
  if (typeof raw.code !== 'string' || !Array.isArray(raw.members)) {
    return { ok: false, reason: 'malformed' };
  }
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 0) {
    return { ok: false, reason: 'malformed' };
  }
  let schema: number;
  if (!Object.hasOwn(raw, 'schemaVersion') || raw.schemaVersion === undefined)
    schema = LEGACY_SNAPSHOT_SCHEMA;
  else if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
    return { ok: false, reason: 'malformed' };
  } else schema = raw.schemaVersion;
  if (schema !== V1_SNAPSHOT_SCHEMA) return { ok: false, reason: 'unsupported' };
  if (raw.game === null || raw.game === undefined)
    return { ok: true, schemaVersion: V1_SNAPSHOT_SCHEMA };
  if (!isRecord(raw.game) || typeof raw.game.phase !== 'string') {
    return { ok: false, reason: 'malformed' };
  }
  if (LEGACY_PHASES.includes(raw.game.phase)) return { ok: false, reason: 'incompatible' };
  if (!(V1_PHASES as readonly string[]).includes(raw.game.phase)) {
    return { ok: false, reason: 'malformed' };
  }
  if (!Array.isArray(raw.game.seatOrder) || !isRecord(raw.game.hands)) {
    return { ok: false, reason: 'malformed' };
  }
  return { ok: true, schemaVersion: V1_SNAPSHOT_SCHEMA };
}
