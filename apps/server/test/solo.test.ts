import { loadCatalog } from '@son-yorum/content';
import type { TimerSettings } from '@son-yorum/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoom, createSoloRoom, rematch, requestJoin, startGame } from '../src/rooms/logic.js';
import { closeAll, startTestServer, TestClient, type TestServer } from './harness.js';

const TIMERS: TimerSettings = {
  normalTurnMs: null,
  reactionMs: null,
  evaluationMs: null,
};

describe('single-player sessions', () => {
  let server: TestServer;
  const clients: TestClient[] = [];

  afterEach(async () => {
    closeAll(clients);
    clients.length = 0;
    await server.server.close();
    await server.pool.end();
  });

  it('keeps the room private and pauses while the human is away', async () => {
    const first = await startTestServer();
    await first.server.close();
    server = await startTestServer(
      { disconnectGraceMs: 400 },
      { pool: first.pool, clock: first.clock, paceBot: () => 15 },
    );
    const human = await TestClient.connect(server.url);
    clients.push(human);
    const ack = await human.socket.emitWithAck('room:createSolo', {
      nickname: 'Ada',
      botCount: 2,
      difficulty: 'normal',
      speed: 'fast',
      timers: TIMERS,
    });
    if (!ack.ok) throw new Error(ack.errorCode);
    human.session = ack;
    await human.until(() => human.privateState !== null);
    expect(human.room?.mode).toBe('single');
    expect(human.room?.ownerId).toBe(human.id);
    expect(human.room?.members.filter((member) => member.bot)).toHaveLength(2);
    expect(human.room?.status).toBe('playing');
    const outsider = await TestClient.connect(server.url);
    clients.push(outsider);
    const joined = await outsider.join(human.room?.code ?? '', 'Bora');
    expect(joined.ok).toBe(false);
    if (!joined.ok) expect(joined.errorCode).toBe('SOLO_PRIVATE');

    const code = human.room?.code ?? '';
    const handIds = new Set(human.privateState?.hand.map((card) => card.instanceId) ?? []);
    const publicDump = JSON.stringify(human.publicState);
    for (const id of handIds) expect(publicDump.includes(`"instanceId":"${id}"`)).toBe(false);

    if (human.publicState?.currentPlayerId !== human.id) {
      await human.until(() => human.publicState?.currentPlayerId === human.id, 8000);
    }
    const before = server.server.manager.snapshot(code)?.version ?? 0;
    human.close();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(server.server.manager.snapshot(code)?.version).toBe(before);
    const again = await TestClient.connect(server.url);
    clients.push(again);
    const resumed = await again.resume(code, ack.token);
    expect(resumed.ok).toBe(true);
    await again.until(() => again.privateState !== null);
    expect(again.privateState?.hand.length).toBeGreaterThan(0);
    const left = await again.send('room:leave', {});
    expect(left.ok).toBe(true);
    expect(server.server.manager.snapshot(code)).toBeUndefined();
  });
});

describe('single-player rematch', () => {
  it('deals a fresh game and keeps the human, bots, and timers', () => {
    const catalog = loadCatalog();
    const room = createSoloRoom({
      startingComments: undefined,
      deckLanguage: undefined,
      capsOnly: undefined,
      id: 'room-1',
      code: 'ABCDEF',
      ownerId: 'human',
      nickname: 'Ada',
      tokenHash: 'human-token',
      now: 0,
      timers: TIMERS,
      bots: [
        {
          id: 'b1',
          nickname: 'Deniz',
          tokenHash: 'bot-token-1',
          difficulty: 'hard',
          speed: 'slow',
        },
        { id: 'b2', nickname: 'Ece', tokenHash: 'bot-token-2', difficulty: 'hard', speed: 'slow' },
      ],
    });
    const started = startGame(room, 'human', 11, catalog, 0);
    expect(started.ok).toBe(true);
    if (!started.ok || started.room.game === null) return;
    expect(started.room.game.matchMode).toBe('single');
    expect(started.room.game.humanId).toBe('human');
    started.room.game.phase = 'FINISHED';
    started.room.game.rankings = ['human', 'b1', 'b2'];
    started.room.game.direction = -1;
    started.room.game.retweetMemory = 'attack_two';
    const again = rematch(started.room, 'human', 29, catalog, 50);
    expect(again.ok).toBe(true);
    if (!again.ok || again.room.game === null) return;
    expect(again.room.mode).toBe('single');
    expect(again.room.ownerId).toBe('human');
    expect(again.room.members.map((member) => member.bot?.difficulty)).toEqual([
      undefined,
      'hard',
      'hard',
    ]);
    expect(again.room.members.map((member) => member.bot?.speed)).toEqual([
      undefined,
      'slow',
      'slow',
    ]);
    expect(again.room.settings.timers).toEqual(TIMERS);
    expect(again.room.game.phase).toBe('TURN');
    expect(again.room.game.rankings).toEqual([]);
    expect(again.room.game.direction).toBe(1);
    expect(again.room.game.retweetMemory).toBeNull();
    expect(again.room.game.pendingAttack).toBeNull();
    expect(again.room.game.humanId).toBe('human');
    expect(again.room.game.matchMode).toBe('single');
    expect(again.room.game.hands.human?.length).toBe(6);
    const outsider = requestJoin(again.room, {
      memberId: 'stranger',
      nickname: 'Bora',
      tokenHash: 'nope',
    });
    expect(outsider.ok).toBe(false);
    if (!outsider.ok) expect(outsider.errorCode).toBe('SOLO_PRIVATE');
  });

  it('leaves a multiplayer rematch on the multiplayer rules', () => {
    const catalog = loadCatalog();
    const room = createRoom({
      id: 'room-2',
      code: 'GHIJKL',
      ownerId: 'p1',
      nickname: 'Ada',
      tokenHash: 't1',
      now: 0,
    });
    room.members.push({
      id: 'p2',
      nickname: 'Bora',
      joinOrder: 1,
      role: 'player',
      tokenHash: 't2',
    });
    room.nextJoinOrder = 2;
    const started = startGame(room, 'p1', 3, catalog, 0);
    expect(started.ok).toBe(true);
    if (!started.ok || started.room.game === null) return;
    expect(started.room.game.matchMode).toBe('multiplayer');
    started.room.game.phase = 'FINISHED';
    const again = rematch(started.room, 'p1', 4, catalog, 10);
    expect(again.ok).toBe(true);
    if (!again.ok || again.room.game === null) return;
    expect(again.room.mode).toBe('multiplayer');
    expect(again.room.game.matchMode).toBe('multiplayer');
    expect(again.room.game.humanId).toBeNull();
    expect(again.room.game.phase).toBe('TURN');
  });
});
