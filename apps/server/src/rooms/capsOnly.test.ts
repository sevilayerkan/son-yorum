import { loadCatalog } from '@son-yorum/content';
import type { ContentCatalog } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { createRoom, rematch, startGame, updateSettings } from './logic.js';
import { roomView } from './projection.js';
import type { RoomSnapshot } from './types.js';

const TIMERS = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
const base = loadCatalog();
const PICTURES: ContentCatalog = {
  ...base,
  comments: base.comments.map((card, index) =>
    index < 40 ? { ...card, image: `caps-${String(index)}.webp` } : card,
  ),
};
const pictureIds = new Set(PICTURES.comments.slice(0, 40).map((card) => card.id));

function lobby(): RoomSnapshot {
  const room = createRoom({
    id: 'r1',
    code: 'ABCDEF',
    ownerId: 'p1',
    nickname: 'Ada',
    tokenHash: 'h',
    now: 0,
  });
  room.members.push({ id: 'p2', nickname: 'Bora', joinOrder: 1, role: 'player', tokenHash: 'h' });
  return room;
}

function must(result: ReturnType<typeof updateSettings>): RoomSnapshot {
  if (!result.ok) throw new Error(result.errorCode);
  return result.room;
}

function onlyPictures(room: RoomSnapshot): boolean {
  return Object.values(room.game?.cards ?? {})
    .filter((card) => card.kind === 'comment')
    .every((card) => pictureIds.has(card.contentId));
}

describe('caps-only setting', () => {
  it('is off by default, owner-only, locked in the game and kept on rematch', () => {
    const room = lobby();
    expect(roomView(room, 'p1', new Set()).settings.capsOnly).toBe(false);
    expect(updateSettings(room, 'p2', TIMERS, { capsOnly: true })).toMatchObject({
      errorCode: 'NOT_OWNER',
    });
    const chosen = must(updateSettings(room, 'p1', TIMERS, { capsOnly: true }));
    const kept = must(updateSettings(chosen, 'p1', TIMERS, { startingComments: 4 }));
    expect(roomView(kept, 'p2', new Set()).settings.capsOnly).toBe(true);

    const playing = must(startGame(kept, 'p1', 7, PICTURES, 0));
    expect(onlyPictures(playing)).toBe(true);
    expect(updateSettings(playing, 'p1', TIMERS, { capsOnly: false })).toMatchObject({
      errorCode: 'NOT_IN_LOBBY',
    });
    if (playing.game) playing.game.phase = 'FINISHED';
    expect(onlyPictures(must(rematch(playing, 'p1', 9, PICTURES, 0)))).toBe(true);
  });

  it('does not start with a deck that has too few pictures', () => {
    const textOnly = {
      ...base,
      comments: base.comments.filter((card) => card.image === undefined),
    };
    const room = must(updateSettings(lobby(), 'p1', TIMERS, { capsOnly: true }));
    expect(startGame(room, 'p1', 7, textOnly, 0)).toMatchObject({
      ok: false,
      errorCode: 'INSUFFICIENT_CONTENT',
    });
  });
});
