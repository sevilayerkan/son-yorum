import { INITIAL_COMMENTS, awaitedActions, toPublicView, type GameState } from '@son-yorum/engine';
import type { PublicGameMessage, RoomView } from '@son-yorum/shared';
import { roomStatus, type RoomSnapshot } from './types.js';

export function connectedActiveCount(game: GameState, connectedIds: ReadonlySet<string>): number {
  return game.seatOrder.filter(
    (id) => game.players[id]?.status === 'active' && connectedIds.has(id),
  ).length;
}

/** Soonest running deadline, including the host's evaluation reminder. */
export function deadlineOf(game: GameState): number | null {
  let best: number | null = null;
  for (const action of awaitedActions(game)) {
    if (action.durationMs === null) continue;
    const at = action.startedAt + action.durationMs;
    if (best === null || at < best) best = at;
  }
  return best;
}

export function roomView(
  room: RoomSnapshot,
  selfId: string,
  connectedIds: ReadonlySet<string>,
): RoomView {
  const playing = room.game !== null && roomStatus(room) === 'playing';
  return {
    code: room.code,
    version: room.version,
    status: roomStatus(room),
    ownerId: room.ownerId,
    mode: room.mode === 'single' ? 'single' : 'multiplayer',
    settings: {
      timers: { ...room.settings.timers },
      evaluationMode: room.settings.evaluationMode === 'vote' ? 'vote' : 'host',
      startingComments: room.settings.startingComments ?? INITIAL_COMMENTS,
      deckLanguage: room.settings.deckLanguage ?? 'tr',
      capsOnly: room.settings.capsOnly ?? false,
    },
    members: [...room.members]
      .sort((a, b) => a.joinOrder - b.joinOrder)
      .map((m) => ({
        id: m.id,
        nickname: m.nickname,
        role: m.role,
        joinOrder: m.joinOrder,
        connected: connectedIds.has(m.id),
        bot: m.bot !== undefined,
      })),
    selfId,
    paused: playing
      ? room.hostPausedAt !== undefined ||
        connectedActiveCount(room.game as GameState, connectedIds) < 2
      : connectedIds.size === 0,
    hostPaused: playing && room.hostPausedAt !== undefined,
  };
}

export function publicGameMessage(
  game: GameState,
  connectedIds: ReadonlySet<string>,
  botIds: ReadonlySet<string> = new Set(),
): PublicGameMessage {
  return {
    ...toPublicView(game, connectedIds),
    deadlineAt: deadlineOf(game),
    disconnectedPlayerIds: game.seatOrder.filter(
      (id) => game.players[id]?.status === 'active' && !connectedIds.has(id) && !botIds.has(id),
    ),
  };
}
