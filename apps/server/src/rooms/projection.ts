import {
  toPublicView,
  type AwaitKind,
  type GameState,
  type TimerSettings,
} from '@son-yorum/engine';
import type { PublicGameMessage, RoomView } from '@son-yorum/shared';
import { roomStatus, type RoomSnapshot } from './types.js';

export function timerFor(kind: AwaitKind, timers: TimerSettings): number | null {
  switch (kind) {
    case 'specialTurn':
    case 'noteTurn':
      return timers.specialTurnMs;
    case 'attack':
      return timers.attackResponseMs;
    case 'selection':
    case 'noteReselect':
    case 'pin':
      return timers.selectionMs;
    case 'discussion':
      return timers.discussionMs;
    case 'nextRound':
      return null;
  }
}

export function deadlineOf(game: GameState): number | null {
  const kind = toPublicView(game).awaiting[0]?.kind;
  if (kind === undefined) return null;
  const timer = timerFor(kind, game.settings.timers);
  return timer === null ? null : game.awaitStartedAt + timer;
}

export function roomView(
  room: RoomSnapshot,
  selfId: string,
  connectedIds: ReadonlySet<string>,
): RoomView {
  return {
    code: room.code,
    version: room.version,
    status: roomStatus(room),
    ownerId: room.ownerId,
    settings: { timers: { ...room.settings.timers } },
    members: [...room.members]
      .sort((a, b) => a.joinOrder - b.joinOrder)
      .map((m) => ({
        id: m.id,
        nickname: m.nickname,
        role: m.role,
        joinOrder: m.joinOrder,
        connected: connectedIds.has(m.id),
      })),
    selfId,
    paused: connectedIds.size === 0,
  };
}

export function publicGameMessage(
  game: GameState,
  connectedIds: ReadonlySet<string>,
): PublicGameMessage {
  return {
    ...toPublicView(game),
    deadlineAt: deadlineOf(game),
    disconnectedPlayerIds: game.seatOrder.filter(
      (id) => game.players[id]?.status === 'active' && !connectedIds.has(id),
    ),
  };
}
