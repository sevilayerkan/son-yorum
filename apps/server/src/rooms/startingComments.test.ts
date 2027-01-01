import { loadCatalog } from '@son-yorum/content';
import { describe, expect, it } from 'vitest';
import { createRoom, createSoloRoom, rematch, startGame, updateSettings } from './logic.js';
import { roomView } from './projection.js';
import type { RoomSnapshot } from './types.js';

const TIMERS = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
const BASE = { id: 'r1', code: 'ABCDEF', ownerId: 'p1', nickname: 'Ada', tokenHash: 'h', now: 0 };
const BOT = {
  id: 'p2',
  nickname: 'Bot',
  tokenHash: 'h',
  difficulty: 'normal' as const,
  speed: 'fast' as const,
};

function lobby(): RoomSnapshot {
  const room = createRoom(BASE);
  room.members.push({ id: 'p2', nickname: 'Bora', joinOrder: 1, role: 'player', tokenHash: 'h' });
  return room;
}

function must(result: ReturnType<typeof updateSettings>): RoomSnapshot {
  if (!result.ok) throw new Error(result.errorCode);
  return result.room;
}

function comments(room: RoomSnapshot, id: string): number {
  const game = room.game;
  return (game?.hands[id] ?? []).filter((card) => game?.cards[card]?.kind === 'comment').length;
}

describe('starting comments setting', () => {
  it('defaults to five, keeps the saved number when omitted and survives a rematch', () => {
    const room = lobby();
    expect(roomView(room, 'p1', new Set()).settings.startingComments).toBe(5);
    expect(updateSettings(room, 'p2', TIMERS, { startingComments: 3 })).toMatchObject({
      ok: false,
      errorCode: 'NOT_OWNER',
    });
    const chosen = must(updateSettings(room, 'p1', TIMERS, { startingComments: 8 }));
    expect(room.settings.startingComments).toBeUndefined();
    const kept = must(updateSettings(chosen, 'p1', TIMERS, { evaluationMode: 'host' }));
    expect(roomView(kept, 'p2', new Set()).settings.startingComments).toBe(8);

    const playing = must(startGame(kept, 'p1', 7, loadCatalog(), 0));
    expect([comments(playing, 'p1'), comments(playing, 'p2')]).toEqual([8, 8]);
    expect(updateSettings(playing, 'p1', TIMERS, { startingComments: 3 })).toMatchObject({
      ok: false,
      errorCode: 'NOT_IN_LOBBY',
    });

    if (playing.game) playing.game.phase = 'FINISHED';
    const again = must(rematch(playing, 'p1', 9, loadCatalog(), 0));
    expect([comments(again, 'p1'), comments(again, 'p2')]).toEqual([8, 8]);
  });

  it('deals the chosen hand in single-player, and five without a choice', () => {
    for (const [startingComments, expected] of [
      [3, 3],
      [undefined, 5],
    ] as const) {
      const room = createSoloRoom({
        ...BASE,
        timers: TIMERS,
        startingComments,
        deckLanguage: undefined,
        capsOnly: undefined,
        bots: [BOT],
      });
      const playing = must(startGame(room, 'p1', 7, loadCatalog(), 0));
      expect([comments(playing, 'p1'), comments(playing, 'p2')]).toEqual([expected, expected]);
    }
  });
});
