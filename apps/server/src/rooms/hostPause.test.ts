import { loadCatalog } from '@son-yorum/content';
import { describe, expect, it } from 'vitest';
import * as logic from './logic.js';
import { roomView } from './projection.js';
import type { RoomSnapshot } from './types.js';

const catalog = loadCatalog();
const T0 = 1_000_000;

function ok(result: logic.LogicResult): RoomSnapshot {
  if (!result.ok) throw new Error(result.errorCode);
  return result.room;
}

/** A running game started at T0 with p1 as host. */
function playingRoom(count = 2): RoomSnapshot {
  let room = logic.createRoom({
    id: 'room-1',
    code: 'K7M2QX',
    ownerId: 'p1',
    nickname: 'Ali',
    tokenHash: 'h1',
    now: T0,
  });
  const ids = ['p1'];
  for (let index = 2; index <= count; index += 1) {
    const id = `p${String(index)}`;
    ids.push(id);
    room = ok(logic.requestJoin(room, { memberId: id, nickname: `Oyuncu ${id}`, tokenHash: id }));
    room = ok(logic.approve(room, 'p1', id, T0));
  }
  return ok(logic.startGame(room, 'p1', 7, catalog, T0, new Set(ids)));
}

const connected = new Set(['p1', 'p2']);

describe('host pause', () => {
  it('stops a running game and shows it to everyone', () => {
    const room = playingRoom();
    const paused = ok(logic.setHostPause(room, 'p1', true, 0, T0 + 500));
    expect(paused.hostPausedAt).toBe(T0 + 500);
    expect(room.hostPausedAt).toBeUndefined();
    for (const viewer of ['p1', 'p2']) {
      const view = roomView(paused, viewer, connected);
      expect(view.paused).toBe(true);
      expect(view.hostPaused).toBe(true);
    }
    expect(roomView(room, 'p2', connected)).toMatchObject({ paused: false, hostPaused: false });
  });

  it('rejects game commands while stopped and leaves the state untouched', () => {
    const paused = ok(logic.setHostPause(playingRoom(), 'p1', true, 0, T0));
    const before = structuredClone(paused);
    const actorId = paused.game?.turnPlayerId ?? 'p1';
    const result = logic.gameCommand(paused, { type: 'drawCard', actorId }, T0 + 10, connected);
    expect(result).toEqual({ ok: false, errorCode: 'GAME_PAUSED' });
    expect(logic.autoAct(paused, actorId, 'turn', T0 + 10, connected)).toEqual({
      ok: false,
      errorCode: 'GAME_PAUSED',
    });
    expect(logic.connectionLapsed(paused, 'p2', T0 + 10, connected)).toEqual({
      ok: false,
      errorCode: 'GAME_PAUSED',
    });
    expect(paused).toEqual(before);
  });

  it('moves every running clock by the frozen interval on resume', () => {
    const room = playingRoom();
    const paused = ok(logic.setHostPause(room, 'p1', true, 0, T0));
    const resumed = ok(logic.setHostPause(paused, 'p1', false, 9_000, T0 + 9_000));
    expect(resumed.hostPausedAt).toBeUndefined();
    expect(resumed.game?.turnStartedAt).toBe((room.game?.turnStartedAt ?? 0) + 9_000);
    expect(resumed.game?.phaseStartedAt).toBe((room.game?.phaseStartedAt ?? 0) + 9_000);
    expect(paused.game?.turnStartedAt).toBe(room.game?.turnStartedAt);
    const actorId = resumed.game?.turnPlayerId ?? 'p1';
    expect(
      logic.gameCommand(resumed, { type: 'drawCard', actorId }, T0 + 9_010, connected).ok,
    ).toBe(true);
  });

  it('only lets the current host stop or resume', () => {
    const room = playingRoom();
    expect(logic.setHostPause(room, 'p2', true, 0, T0)).toEqual({
      ok: false,
      errorCode: 'NOT_OWNER',
    });
    const paused = ok(logic.setHostPause(room, 'p1', true, 0, T0));
    expect(logic.setHostPause(paused, 'p2', false, 0, T0)).toEqual({
      ok: false,
      errorCode: 'NOT_OWNER',
    });
  });

  it('refuses outside a running game and refuses a repeat of the same state', () => {
    const lobby = logic.createRoom({
      id: 'room-2',
      code: 'Q2W3E4',
      ownerId: 'p1',
      nickname: 'Ali',
      tokenHash: 'h1',
      now: T0,
    });
    expect(logic.setHostPause(lobby, 'p1', true, 0, T0)).toEqual({
      ok: false,
      errorCode: 'GAME_NOT_RUNNING',
    });
    const room = playingRoom();
    expect(logic.setHostPause(room, 'p1', false, 0, T0)).toEqual({
      ok: false,
      errorCode: 'NOTHING_TO_DO',
    });
    const paused = ok(logic.setHostPause(room, 'p1', true, 0, T0));
    expect(logic.setHostPause(paused, 'p1', true, 0, T0 + 1)).toEqual({
      ok: false,
      errorCode: 'NOTHING_TO_DO',
    });
  });

  it('lets a player leave while stopped and keeps the game stopped', () => {
    const paused = ok(logic.setHostPause(playingRoom(3), 'p1', true, 0, T0));
    const left = ok(
      logic.leave(paused, 'p3', { now: T0 + 5, connectedIds: new Set(['p1', 'p2']) }),
    );
    expect(left.game?.phase).not.toBe('FINISHED');
    expect(left.hostPausedAt).toBe(T0);
    expect(roomView(left, 'p2', connected)).toMatchObject({ paused: true, hostPaused: true });
  });

  it('starts a rematch unpaused', () => {
    const finished = structuredClone(playingRoom());
    if (finished.game === null) throw new Error('setup');
    finished.game.phase = 'FINISHED';
    finished.hostPausedAt = T0;
    expect(roomView(finished, 'p1', connected).hostPaused).toBe(false);
    const rematch = ok(logic.rematch(finished, 'p1', 9, catalog, T0 + 10, connected));
    expect(rematch.hostPausedAt).toBeUndefined();
    expect(roomView(rematch, 'p1', connected)).toMatchObject({ paused: false, hostPaused: false });
  });
});
