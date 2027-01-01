import { loadCatalog } from '@son-yorum/content';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OperationalMetrics } from '../analytics/operational.js';
import { loadConfig } from '../config.js';
import type { RoomStore } from '../persistence/store.js';
import { RoomManager } from './manager.js';
import type { RoomSnapshot } from './types.js';

const TIMERS = { normalTurnMs: null, reactionMs: null, evaluationMs: null };

const managers: RoomManager[] = [];

afterEach(async () => {
  await Promise.all(managers.splice(0).map((manager) => manager.shutdown()));
});

/** Starts a single-player match through the manager and returns the room it stores. */
async function startSolo(
  choices: Partial<Parameters<RoomManager['createSolo']>[1]>,
): Promise<RoomSnapshot> {
  let saved: RoomSnapshot | undefined;
  const store = {
    insert: () => Promise.resolve(true),
    save: (_before: RoomSnapshot, room: RoomSnapshot) => {
      saved = room;
      return Promise.resolve();
    },
    setEmptySince: () => Promise.resolve(),
    markAllEmpty: () => Promise.resolve(),
    recentEvents: () => Promise.resolve([]),
  } as unknown as RoomStore;
  const manager = new RoomManager({
    store,
    channel: { emit: vi.fn(), detach: vi.fn() },
    config: loadConfig({ DATABASE_URL: 'postgres://unused:unused@localhost:1/unused' }),
    metrics: new OperationalMetrics(),
    catalogs: { tr: loadCatalog('tr'), en: loadCatalog('en') },
    paceBot: () => 60_000,
  });
  managers.push(manager);
  const { ack } = await manager.createSolo('socket', {
    nickname: 'Ada',
    botCount: 2,
    difficulty: 'normal',
    speed: 'normal',
    timers: TIMERS,
    ...choices,
  });
  expect(ack.ok).toBe(true);
  if (!saved) throw new Error('room was not saved');
  return saved;
}

function comments(room: RoomSnapshot): string[] {
  const game = room.game;
  return Object.values(game?.cards ?? {})
    .filter((card) => card.kind === 'comment')
    .map((card) => card.contentId);
}

describe('single-player choices', () => {
  it('reach the match: card language and starting hand size', async () => {
    const room = await startSolo({ deckLanguage: 'en', startingComments: 3 });
    expect(comments(room).every((id) => id.startsWith('en_'))).toBe(true);
    for (const hand of Object.values(room.game?.hands ?? {})) expect(hand).toHaveLength(4);
  });

  it('default to the Turkish deck and five comments', async () => {
    const room = await startSolo({});
    expect(comments(room).some((id) => id.startsWith('en_'))).toBe(false);
    for (const hand of Object.values(room.game?.hands ?? {})) expect(hand).toHaveLength(6);
  });
});
