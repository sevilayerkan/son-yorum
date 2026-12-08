import { describe, expect, it } from 'vitest';
import {
  inspectRoomSnapshot,
  reduce,
  V1_PHASES,
  V1_SNAPSHOT_SCHEMA,
  type GameCommand,
} from '../src/index.js';
import { startGame } from './helpers.js';

function lobby(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { code: 'K7M2QX', version: 3, members: [{ id: 'p1' }], game: null, ...extra };
}

describe('snapshot compatibility', () => {
  it('rejects a missing or legacy stamp without mutating the blob', () => {
    const raw = lobby();
    const copy = JSON.parse(JSON.stringify(raw)) as unknown;
    expect(inspectRoomSnapshot(raw)).toEqual({ ok: false, reason: 'unsupported' });
    expect(raw).toEqual(copy);
    expect(
      inspectRoomSnapshot(lobby({ schemaVersion: 0, game: { phase: 'SPECIAL_TURNS' } })),
    ).toEqual({
      ok: false,
      reason: 'unsupported',
    });
  });

  it('accepts a turn-engine lobby and a complete turn snapshot', () => {
    expect(inspectRoomSnapshot(lobby({ schemaVersion: V1_SNAPSHOT_SCHEMA }))).toEqual({
      ok: true,
      schemaVersion: 1,
    });
    expect(
      inspectRoomSnapshot(
        lobby({
          schemaVersion: 1,
          game: { phase: 'TURN', seatOrder: ['p1'], hands: { p1: [] } },
        }),
      ),
    ).toEqual({ ok: true, schemaVersion: 1 });
  });

  it('rejects a legacy phase, a partial turn blob, and an unknown version', () => {
    expect(
      inspectRoomSnapshot(lobby({ schemaVersion: 1, game: { phase: 'SPECIAL_TURNS' } })),
    ).toEqual({
      ok: false,
      reason: 'incompatible',
    });
    for (const phase of V1_PHASES) {
      expect(inspectRoomSnapshot(lobby({ schemaVersion: 1, game: { phase } }))).toEqual({
        ok: false,
        reason: 'malformed',
      });
    }
    expect(inspectRoomSnapshot(lobby({ schemaVersion: 2 }))).toEqual({
      ok: false,
      reason: 'unsupported',
    });
    expect(inspectRoomSnapshot(null)).toEqual({ ok: false, reason: 'malformed' });
  });
});

describe('retired commands', () => {
  it('rejects a phase-engine command without changing state', () => {
    const state = startGame(2);
    const command = { type: 'passSpecial', actorId: 'p1' } as unknown as GameCommand;
    expect(reduce(state, command, { now: 0 })).toMatchObject({
      ok: false,
      error: { code: 'UNKNOWN_COMMAND' },
    });
    expect(state.phase).toBe('TURN');
    expect(state.version).toBe(1);
  });
});
