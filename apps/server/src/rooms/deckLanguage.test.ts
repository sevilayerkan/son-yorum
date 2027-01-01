import { loadCatalog } from '@son-yorum/content';
import { describe, expect, it } from 'vitest';
import { createRoom, createSoloRoom, rematch, startGame, updateSettings } from './logic.js';
import { roomView } from './projection.js';
import type { RoomSnapshot } from './types.js';

const TIMERS = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
const BASE = { id: 'r1', code: 'ABCDEF', ownerId: 'p1', nickname: 'Ada', tokenHash: 'h', now: 0 };

function must(result: ReturnType<typeof updateSettings>): RoomSnapshot {
  if (!result.ok) throw new Error(result.errorCode);
  return result.room;
}

function language(room: RoomSnapshot): string {
  return roomView(room, 'p1', new Set()).settings.deckLanguage;
}

describe('deck language setting', () => {
  it('reads rooms saved without a language as Turkish', () => {
    const room = createRoom(BASE);
    expect(room.settings.deckLanguage).toBeUndefined();
    expect(language(room)).toBe('tr');
    expect(language(createRoom({ ...BASE, deckLanguage: 'en' }))).toBe('en');
  });

  it('belongs to the host, stays when omitted, locks in the game and survives a rematch', () => {
    const room = createRoom(BASE);
    room.members.push({ id: 'p2', nickname: 'Bora', joinOrder: 1, role: 'player', tokenHash: 'h' });
    expect(updateSettings(room, 'p2', TIMERS, { deckLanguage: 'en' })).toMatchObject({
      ok: false,
      errorCode: 'NOT_OWNER',
    });
    const chosen = must(updateSettings(room, 'p1', TIMERS, { deckLanguage: 'en' }));
    expect(language(room)).toBe('tr');
    const kept = must(updateSettings(chosen, 'p1', TIMERS, { startingComments: 4 }));
    expect(language(kept)).toBe('en');

    const playing = must(startGame(kept, 'p1', 7, loadCatalog('en'), 0));
    const played = Object.values(playing.game?.cards ?? {}).filter((c) => c.kind === 'comment');
    expect(played).toHaveLength(240);
    expect(played.every((card) => card.contentId.startsWith('en_comment_'))).toBe(true);
    expect(updateSettings(playing, 'p1', TIMERS, { deckLanguage: 'tr' })).toMatchObject({
      ok: false,
      errorCode: 'NOT_IN_LOBBY',
    });

    if (playing.game) playing.game.phase = 'FINISHED';
    expect(language(must(rematch(playing, 'p1', 9, loadCatalog('en'), 0)))).toBe('en');
  });

  it('is kept for a single-player room', () => {
    const room = createSoloRoom({
      ...BASE,
      timers: TIMERS,
      startingComments: undefined,
      deckLanguage: 'en',
      capsOnly: undefined,
      bots: [{ id: 'p2', nickname: 'Bot', tokenHash: 'h', difficulty: 'normal', speed: 'fast' }],
    });
    expect(language(room)).toBe('en');
  });
});
