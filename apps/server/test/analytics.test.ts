import { randomUUID } from 'node:crypto';
import type { GameEvent, GameState, SpecialEffectId } from '@son-yorum/engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AnalyticsFilter } from '../src/analytics/report.js';
import { VersionConflictError, RoomStore, type StoredEvent } from '../src/persistence/store.js';
import { createRoom, createSoloRoom } from '../src/rooms/logic.js';
import type { RoomSnapshot } from '../src/rooms/types.js';
import {
  closeAll,
  startTestServer,
  startedGame,
  sync,
  TestClient,
  type TestServer,
} from './harness.js';

const SECRET = 'bu gizli klavye metni saklanamaz';
const NICK = 'GizliNickXYZ';
const MARCH = Date.parse('2099-03-01T00:00:00.000Z');
const APRIL = Date.parse('2099-04-01T00:00:00.000Z');
const MARCH_FILTER: AnalyticsFilter = {
  from: new Date(MARCH),
  to: new Date(APRIL),
  mode: 'all',
};

let ctx: TestServer;
let store: RoomStore;

beforeAll(async () => {
  ctx = await startTestServer({
    sweepIntervalMs: 3_600_000,
    roomTtlMs: 7_200_000,
  });
  store = new RoomStore(ctx.pool, ctx.server.analytics);
});

afterAll(async () => {
  await ctx.server.close();
  await ctx.pool.end();
});

function state(partial: Partial<GameState>): GameState {
  return {
    phase: 'TURN',
    round: 1,
    seatOrder: [],
    hands: {},
    cards: {},
    submissions: {},
    pendingAttack: null,
    drawPile: [],
    discardPile: [],
    lastRoundResult: null,
    ...partial,
  } as GameState;
}

function card(id: string, effect: SpecialEffectId): GameState['cards'][string] {
  return { instanceId: id, contentId: effect, kind: 'special', effectId: effect };
}

function dealtGame(ids: readonly string[], round = 1): GameState {
  const hands: Record<string, string[]> = {};
  const cards: GameState['cards'] = {};
  for (const id of ids) {
    const instance = `shield-${id}`;
    hands[id] = [instance];
    cards[instance] = card(instance, 'shield');
  }
  return state({ phase: 'TURN', round, seatOrder: [...ids], hands, cards });
}

async function commit(
  before: RoomSnapshot,
  after: RoomSnapshot,
  events: GameEvent[],
  at: number,
): Promise<RoomSnapshot> {
  const next: RoomSnapshot = { ...after, version: before.version + 1 };
  const stored: StoredEvent[] = events.map((event) => ({ type: event.type, payload: event }));
  await store.save(before, next, before.version, stored, null, new Date(at));
  return next;
}

function lobby(now: number, nickname = 'Ada'): RoomSnapshot {
  return createRoom({
    id: randomUUID(),
    code: randomUUID(),
    ownerId: randomUUID(),
    nickname,
    tokenHash: 'TOKENHASH-GIZLI',
    now,
  });
}

async function analyticsJson(): Promise<string> {
  const tables = [
    'analytics_rooms',
    'analytics_games',
    'analytics_special_stats',
    'analytics_comment_wins',
    'analytics_tweet_stats',
  ];
  const parts: string[] = [];
  for (const table of tables) {
    const rows = await ctx.pool.query(`SELECT to_jsonb(t) AS doc FROM ${table} t`);
    parts.push(JSON.stringify(rows.rows));
  }
  return parts.join('\n');
}

describe('analytics persistence', () => {
  it('rolls back the room write when analytics persistence fails', async () => {
    const failing = new RoomStore(ctx.pool, {
      insertRoom: (client, room, at) => ctx.server.analytics.insertRoom(client, room, at),
      applyCommit: () => Promise.reject(new Error('analytics down')),
      closeRoom: (client, room, at) => ctx.server.analytics.closeRoom(client, room, at),
    });
    const room = lobby(Date.parse('2099-06-01T00:00:00.000Z'));
    expect(await failing.insert(room)).toBe(true);
    const started: RoomSnapshot = { ...room, game: dealtGame([room.ownerId]) };
    await expect(
      failing.save(
        room,
        { ...started, version: 2 },
        1,
        [{ type: 'gameStarted', payload: { type: 'gameStarted', playerIds: [room.ownerId] } }],
        null,
        new Date(room.createdAt + 1_000),
      ),
    ).rejects.toThrow('analytics down');
    const version = await ctx.pool.query<{ version: number }>(
      'SELECT version FROM rooms WHERE id = $1',
      [room.id],
    );
    const games = await ctx.pool.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM analytics_games WHERE room_id = $1',
      [room.id],
    );
    expect(version.rows[0]?.version).toBe(1);
    expect(games.rows[0]?.count).toBe(0);
  });

  it('keeps one room across a rematch and does not count a rejected replay', async () => {
    const room = lobby(Date.parse('2099-05-02T00:00:00.000Z'));
    expect(await store.insert(room)).toBe(true);
    const started = await commit(
      room,
      { ...room, game: dealtGame([room.ownerId]) },
      [{ type: 'gameStarted', playerIds: [room.ownerId] }],
      room.createdAt + 1_000,
    );
    await expect(
      store.save(
        room,
        { ...started, version: 2 },
        1,
        [{ type: 'gameStarted', payload: { type: 'gameStarted', playerIds: [room.ownerId] } }],
        null,
        new Date(room.createdAt + 1_000),
      ),
    ).rejects.toBeInstanceOf(VersionConflictError);
    const finished = await commit(
      started,
      { ...started, game: state({ ...started.game, phase: 'FINISHED' }) },
      [{ type: 'gameFinished', rankings: [room.ownerId] }],
      room.createdAt + 2_000,
    );
    await commit(
      finished,
      { ...finished, game: dealtGame([room.ownerId]) },
      [{ type: 'gameStarted', playerIds: [room.ownerId] }],
      room.createdAt + 3_000,
    );
    const rooms = await ctx.pool.query<{ games_started: number; rematch: Date | null }>(
      `SELECT games_started, first_rematch_started_at AS rematch
       FROM analytics_rooms WHERE room_id = $1`,
      [room.id],
    );
    const games = await ctx.pool.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM analytics_games WHERE room_id = $1',
      [room.id],
    );
    expect(rooms.rows[0]?.games_started).toBe(2);
    expect(rooms.rows[0]?.rematch).not.toBeNull();
    expect(games.rows[0]?.count).toBe(2);
  });

  it('identifies the Flood winner, hides custom text, and attributes Retweet and Son Yorum', async () => {
    const room = lobby(Date.parse('2099-05-03T00:00:00.000Z'), NICK);
    room.code = 'ZZZPRIV';
    expect(await store.insert(room)).toBe(true);
    const playing = state({
      phase: 'TURN',
      round: 1,
      seatOrder: [room.ownerId, 'bot'],
      hands: { [room.ownerId]: ['k'], bot: [] },
      cards: {
        a: { instanceId: 'a', contentId: 'comment_001', kind: 'comment' },
        b: { instanceId: 'b', contentId: 'comment_002', kind: 'comment' },
        flood: card('flood', 'flood'),
        k: card('k', 'keyboard'),
        rt: card('rt', 'retweet'),
      },
      submissions: {},
    });
    const members = [
      ...room.members,
      {
        id: 'bot',
        nickname: 'Bot',
        joinOrder: 1,
        role: 'player' as const,
        tokenHash: 'bot-hash',
        bot: { difficulty: 'hard' as const, speed: 'slow' as const },
      },
    ];
    let current = await commit(
      room,
      { ...room, members, game: playing },
      [
        { type: 'gameStarted', playerIds: [room.ownerId, 'bot'] },
        {
          type: 'specialPlayed',
          playerId: room.ownerId,
          effectId: 'trend',
          viaRetweet: true,
          targetId: null,
        },
        { type: 'tweetChanged', tweetContentId: 'tweet_001' },
        { type: 'sonYorumOpened', playerId: room.ownerId },
        { type: 'autoActed', playerId: room.ownerId, kind: 'sonYorum' },
        { type: 'lastReported', reporterId: 'bot', targetId: room.ownerId, correct: true },
        { type: 'sonYorumOpened', playerId: 'bot' },
        { type: 'lastCalled', playerId: 'bot' },
        { type: 'attackChanged', initiatorId: room.ownerId, targetId: 'bot', total: 2 },
        { type: 'attackChanged', initiatorId: room.ownerId, targetId: 'bot', total: 6 },
        { type: 'attackAccepted', playerId: 'bot', total: 6 },
      ],
      room.createdAt + 1_000,
    );
    const locked = state({
      ...playing,
      hands: { [room.ownerId]: [], bot: [] },
      submissions: {
        [room.ownerId]: {
          commentIds: [],
          keyboardText: SECRET,
          supportIds: ['k'],
          flood: false,
          pinned: false,
        },
      },
    });
    current = await commit(
      current,
      { ...current, game: locked },
      [{ type: 'commentLocked', playerId: room.ownerId }],
      room.createdAt + 2_000,
    );
    const revealed = state({
      ...locked,
      phase: 'EVALUATION',
      submissions: {
        [room.ownerId]: {
          commentIds: ['a', 'b'],
          keyboardText: null,
          supportIds: ['flood'],
          flood: true,
          pinned: false,
        },
      },
    });
    current = await commit(
      current,
      { ...current, game: revealed },
      [{ type: 'commentsRevealed', entries: [] }],
      room.createdAt + 3_000,
    );
    await commit(
      current,
      {
        ...current,
        game: state({
          ...revealed,
          phase: 'TURN',
          submissions: {},
          lastRoundResult: { winnerId: room.ownerId, commentInstanceId: 'b' },
        }),
      },
      [{ type: 'winnerChosen', winnerId: room.ownerId }],
      room.createdAt + 4_000,
    );

    const wins = await ctx.pool.query<{ content_id: string; custom: boolean; flood: boolean }>(
      `SELECT content_id, custom, flood FROM analytics_comment_wins w
       JOIN analytics_games g ON g.game_id = w.game_id
       WHERE g.room_id = $1`,
      [room.id],
    );
    expect(wins.rows).toEqual([{ content_id: 'comment_002', custom: false, flood: true }]);
    const stats = await ctx.pool.query<{
      effect_id: string;
      raw_plays: number;
      effective_plays: number;
    }>(
      `SELECT effect_id, raw_plays, effective_plays FROM analytics_special_stats s
       JOIN analytics_games g ON g.game_id = s.game_id
       WHERE g.room_id = $1 AND actor_kind = 'human' AND effect_id IN ('retweet', 'trend', 'keyboard')`,
      [room.id],
    );
    expect(stats.rows).toEqual(
      expect.arrayContaining([
        { effect_id: 'retweet', raw_plays: 1, effective_plays: 0 },
        { effect_id: 'trend', raw_plays: 0, effective_plays: 1 },
        { effect_id: 'keyboard', raw_plays: 1, effective_plays: 1 },
      ]),
    );
    const game = await ctx.pool.query(
      `SELECT tweets_replaced, attack_chains, attack_length_sum, attack_penalty_sum,
              son_missed_human, son_calls_bot, son_penalties_human, keyboard_human,
              evaluated_human, flood_human, catalog_human
       FROM analytics_games WHERE room_id = $1`,
      [room.id],
    );
    expect(game.rows[0]).toMatchObject({
      tweets_replaced: 1,
      attack_chains: 1,
      attack_length_sum: 2,
      attack_penalty_sum: 6,
      son_missed_human: 1,
      son_calls_bot: 1,
      son_penalties_human: 1,
      keyboard_human: 1,
      evaluated_human: 1,
      flood_human: 1,
      catalog_human: 2,
    });
    const dump = await analyticsJson();
    expect(dump).not.toContain(SECRET);
    expect(dump).not.toContain(NICK);
    expect(dump).not.toContain('ZZZPRIV');
    expect(dump).not.toContain('TOKENHASH-GIZLI');
    expect(dump).not.toContain('comment_001');
  });

  it('aggregates the room funnel, sizes, and empty ranges without treating pending as failure', async () => {
    const opened = lobby(MARCH);
    const played = lobby(MARCH);
    const pending = lobby(MARCH);
    const solo = createSoloRoom({
      startingComments: undefined,
      deckLanguage: undefined,
      capsOnly: undefined,
      id: randomUUID(),
      code: randomUUID(),
      ownerId: randomUUID(),
      nickname: 'Ada',
      tokenHash: 'solo-hash',
      now: MARCH,
      timers: { normalTurnMs: null, reactionMs: null, evaluationMs: null },
      bots: [0, 1, 2].map((index) => ({
        id: randomUUID(),
        nickname: `Bot${String(index)}`,
        tokenHash: `bot-${String(index)}`,
        difficulty: 'normal' as const,
        speed: 'fast' as const,
      })),
    });
    for (const room of [opened, played, pending, solo]) expect(await store.insert(room)).toBe(true);

    const guest = randomUUID();
    const seated = await commit(
      played,
      {
        ...played,
        members: [
          ...played.members,
          { id: guest, nickname: 'Konuk', joinOrder: 1, role: 'player', tokenHash: 'guest-hash' },
        ],
        nextJoinOrder: 2,
        settings: { timers: { normalTurnMs: 30_000, reactionMs: 15_000, evaluationMs: null } },
      },
      [],
      MARCH,
    );
    const ids = [played.ownerId, guest];
    const started = await commit(
      seated,
      { ...seated, game: dealtGame(ids) },
      [
        { type: 'gameStarted', playerIds: ids },
        { type: 'tweetChanged', tweetContentId: 'tweet_010' },
      ],
      MARCH + 60_000,
    );
    const finished = await commit(
      started,
      { ...started, game: state({ ...started.game, phase: 'FINISHED', round: 4 }) },
      [
        { type: 'playerFinished', playerId: played.ownerId, rank: 1 },
        { type: 'gameFinished', rankings: [played.ownerId, guest] },
      ],
      MARCH + 180_000,
    );
    await commit(
      finished,
      { ...finished, game: dealtGame(ids) },
      [
        { type: 'gameStarted', playerIds: ids },
        { type: 'tweetChanged', tweetContentId: 'tweet_011' },
      ],
      MARCH + 200_000,
    );
    const soloIds = solo.members.map((member) => member.id);
    await commit(
      solo,
      { ...solo, game: dealtGame(soloIds) },
      [{ type: 'gameStarted', playerIds: soloIds }],
      MARCH + 5_000,
    );
    const client = await ctx.pool.connect();
    try {
      await client.query('BEGIN');
      await ctx.server.analytics.closeRoom(client, opened, new Date(MARCH + 10_000));
      await client.query('COMMIT');
    } finally {
      client.release();
    }

    const report = await ctx.server.analytics.roomReport(MARCH_FILTER);
    expect(report.reportingTimezone).toBe('UTC');
    expect(report.roomsCreated).toBe(4);
    expect(report.multiplayerRooms).toBe(3);
    expect(report.soloRooms).toBe(1);
    expect(report.gamesPerRoom).toBeCloseTo(0.75, 5);
    expect(report.multiplayerRoomSize.average).toBeCloseTo(4 / 3, 5);
    expect(report.multiplayerRoomSize.median).toBe(1);
    expect(report.multiplayerRoomSize.mostCommon).toBe(1);
    expect(report.multiplayerRoomSize.maximum).toBe(2);
    expect(report.multiplayerRoomSize.size1Rooms).toBe(2);
    expect(report.multiplayerRoomSize.distribution['2']).toBe(1);
    expect(report.multiplayerRoomSize.distribution['16']).toBe(0);
    expect(report.startedMultiplayerRoomSize).toMatchObject({
      rooms: 1,
      average: 2,
      median: 2,
      mostCommon: 2,
      maximum: 2,
      size1Rooms: 0,
    });
    expect(report.startedMultiplayerRoomSize.distribution['2']).toBe(1);
    expect(report.startedMultiplayerRoomSize.distribution['3']).toBe(0);
    expect(report.averageHumansAtGameStart).toBe(2);
    expect(report.lobbyWaitMs).toMatchObject({ rooms: 1 });
    expect(report.lobbyWaitMs.average).toBeCloseTo(60_000, 0);
    expect(report.funnel).toMatchObject({
      created: 3,
      twoHumans: 1,
      started: 1,
      completed: 1,
      rematch: 1,
      pendingLobbies: 1,
      closedWithoutStarting: 1,
    });
    expect(report.funnel.createdToStarted).toBeCloseTo(1 / 3, 5);
    expect(report.funnel.roomConversionRate).toBe(report.funnel.createdToStarted);
    expect(report.funnel.startedToCompleted).toBe(1);
    expect(report.funnel.completedToRematch).toBe(1);
    expect(report.funnel.lobbyAbandonmentRate).toBeCloseTo(0.5, 5);

    const games = await ctx.server.analytics.gameReport(MARCH_FILTER);
    expect(games.started).toBe(3);
    expect(games.completed).toBe(1);
    expect(games.abandoned).toBe(0);
    expect(games.ongoing).toBe(2);
    expect(games.soloGames).toBe(1);
    expect(games.completionRate).toBe(1);
    expect(games.abandonmentRate).toBe(0);
    expect(games.rematchCount).toBe(1);
    expect(games.completedFollowedByRematch).toBe(1);
    expect(games.rematchRate).toBe(1);
    expect(games.durationMs.average).toBeCloseTo(120_000, 0);
    expect(games.abandonedDurationMs.average).toBeNull();
    expect(games.timeToFirstFinishMs.average).toBeCloseTo(120_000, 0);
    expect(games.rounds.average).toBe(4);
    expect(games.durationByStartingPlayers).toEqual([
      expect.objectContaining({ playerCount: 2, games: 1 }),
    ]);
    expect(games.soloPreferences).toMatchObject({
      rooms: 1,
      averageBots: 3,
      difficulty: { normal: 1, easy: 0, hard: 0 },
      speed: { fast: 1, normal: 0, slow: 0 },
    });
    expect(games.timers.turn).toEqual({ unlimited: 1, values: [{ ms: 30_000, games: 2 }] });
    expect(games.timers.evaluation.unlimited).toBe(3);

    const cards = await ctx.server.analytics.cardReport({ ...MARCH_FILTER, mode: 'multiplayer' });
    const shield = cards.specials.find(
      (row) => row.effectId === 'shield' && row.actorKind === 'human',
    );
    expect(cards.startedGames).toBe(2);
    expect(shield?.dealt).toBe(4);
    expect(shield?.rawPerStartedGame).toBe(0);
    expect(shield?.acquiredPerStartedGame).toBe(2);
    expect(cards.tweets).toMatchObject({ presentations: 2, replacements: 0, replacementRate: 0 });
    expect(cards.comments.winRate).toBeNull();
    expect(cards.sonYorum.callRate).toBeNull();
    expect(cards.flood.winRate).toBeNull();
    expect(cards.attacks.averageChainLength).toBeNull();

    const soloOnly = await ctx.server.analytics.roomReport({ ...MARCH_FILTER, mode: 'single' });
    expect(soloOnly.roomsCreated).toBe(1);
    expect(soloOnly.funnel.created).toBe(0);
    expect(soloOnly.funnel.createdToStarted).toBeNull();
    expect(soloOnly.funnel.lobbyAbandonmentRate).toBeNull();
    expect(soloOnly.multiplayerRoomSize.rooms).toBe(0);
    expect(soloOnly.multiplayerRoomSize.average).toBeNull();
    expect(soloOnly.startedMultiplayerRoomSize.rooms).toBe(0);
    expect(soloOnly.startedMultiplayerRoomSize.average).toBeNull();
    expect(soloOnly.gamesPerRoom).toBe(1);

    const empty = await ctx.server.analytics.roomReport({
      from: new Date('1990-01-01T00:00:00.000Z'),
      to: new Date('1990-02-01T00:00:00.000Z'),
      mode: 'all',
    });
    expect(empty.roomsCreated).toBe(0);
    expect(empty.gamesPerRoom).toBeNull();
    expect(empty.funnel.createdToStarted).toBeNull();
    expect(empty.funnel.lobbyAbandonmentRate).toBeNull();
    expect(empty.multiplayerRoomSize.distribution['2']).toBe(0);
    expect(empty.startedMultiplayerRoomSize.rooms).toBe(0);
    expect(empty.startedMultiplayerRoomSize.mostCommon).toBeNull();
    expect(empty.startedMultiplayerRoomSize.distribution['2']).toBe(0);
    const emptyGames = await ctx.server.analytics.gameReport({
      from: new Date('1990-01-01T00:00:00.000Z'),
      to: new Date('1990-02-01T00:00:00.000Z'),
      mode: 'all',
    });
    expect(emptyGames.started).toBe(0);
    expect(emptyGames.completionRate).toBeNull();
    expect(emptyGames.rematchCount).toBe(0);
    expect(emptyGames.completedFollowedByRematch).toBe(0);
    expect(emptyGames.rematchRate).toBeNull();
    expect(emptyGames.abandonmentRate).toBeNull();
    expect(emptyGames.durationMs.average).toBeNull();
    const emptyCards = await ctx.server.analytics.cardReport({
      from: new Date('1990-01-01T00:00:00.000Z'),
      to: new Date('1990-02-01T00:00:00.000Z'),
      mode: 'all',
    });
    expect(emptyCards.startedGames).toBe(0);
    expect(emptyCards.specials).toHaveLength(34);
    expect(emptyCards.specials.every((row) => row.rawPerStartedGame === null)).toBe(true);
  });

  it('keeps the game rematch rate inside the completed-game cohort', async () => {
    const july = Date.parse('2099-07-15T00:00:00.000Z');
    const august = Date.parse('2099-08-01T00:00:00.000Z');
    const early = lobby(july);
    const late = lobby(august);
    expect(await store.insert(early)).toBe(true);
    expect(await store.insert(late)).toBe(true);
    const earlyStarted = await commit(
      early,
      { ...early, game: dealtGame([early.ownerId]) },
      [{ type: 'gameStarted', playerIds: [early.ownerId] }],
      july + 1_000,
    );
    const earlyFinished = await commit(
      earlyStarted,
      { ...earlyStarted, game: state({ ...earlyStarted.game, phase: 'FINISHED' }) },
      [{ type: 'gameFinished', rankings: [early.ownerId] }],
      july + 2_000,
    );
    await commit(
      earlyFinished,
      { ...earlyFinished, game: dealtGame([early.ownerId]) },
      [{ type: 'gameStarted', playerIds: [early.ownerId] }],
      august + 1_000,
    );
    const lateStarted = await commit(
      late,
      { ...late, game: dealtGame([late.ownerId]) },
      [{ type: 'gameStarted', playerIds: [late.ownerId] }],
      august + 3_000,
    );
    const lateFinished = await commit(
      lateStarted,
      { ...lateStarted, game: state({ ...lateStarted.game, phase: 'FINISHED' }) },
      [{ type: 'gameFinished', rankings: [late.ownerId] }],
      august + 4_000,
    );
    await commit(
      lateFinished,
      { ...lateFinished, game: dealtGame([late.ownerId]) },
      [{ type: 'gameStarted', playerIds: [late.ownerId] }],
      august + 5_000,
    );
    const games = await ctx.server.analytics.gameReport({
      from: new Date(august),
      to: new Date('2099-09-01T00:00:00.000Z'),
      mode: 'all',
    });
    expect(games.completed).toBe(1);
    expect(games.rematchCount).toBe(2);
    expect(games.completedFollowedByRematch).toBe(1);
    expect(games.rematchRate).toBe(1);
    const rooms = await ctx.server.analytics.roomReport({
      from: new Date(august),
      to: new Date('2099-09-01T00:00:00.000Z'),
      mode: 'all',
    });
    expect(rooms.funnel.completedToRematch).toBe(1);
    expect(rooms.funnel.pendingLobbies).toBe(0);
    expect(rooms.funnel.closedWithoutStarting).toBe(0);
  });

  it('does not invent history for a room that already existed, and purges closed rooms older than 365 days', async () => {
    const legacy = lobby(Date.parse('2099-07-01T00:00:00.000Z'));
    await ctx.pool.query(
      'INSERT INTO rooms (id, code, version, snapshot) VALUES ($1, $2, $3, $4)',
      [legacy.id, legacy.code, legacy.version, JSON.stringify(legacy)],
    );
    await store.save(
      legacy,
      { ...legacy, version: 2, game: dealtGame([legacy.ownerId]) },
      1,
      [{ type: 'gameStarted', payload: { type: 'gameStarted', playerIds: [legacy.ownerId] } }],
      null,
      new Date(legacy.createdAt + 1_000),
    );
    const missing = await ctx.pool.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM analytics_rooms WHERE room_id = $1',
      [legacy.id],
    );
    expect(missing.rows[0]?.count).toBe(0);

    const dayMs = 24 * 60 * 60 * 1000;
    const now = new Date('2021-07-01T00:00:00.000Z');
    const old = lobby(Date.parse('2020-01-01T00:00:00.000Z'));
    const boundary = lobby(Date.parse('2020-06-01T00:00:00.000Z'));
    const younger = lobby(Date.parse('2020-07-01T00:00:00.000Z'));
    const fresh = lobby(Date.parse('2099-07-02T00:00:00.000Z'));
    for (const room of [old, boundary, younger, fresh]) {
      expect(await store.insert(room)).toBe(true);
    }
    const oldPlayed = await commit(
      old,
      { ...old, game: dealtGame([old.ownerId]) },
      [{ type: 'gameStarted', playerIds: [old.ownerId] }],
      old.createdAt + 1_000,
    );
    const youngerPlayed = await commit(
      younger,
      { ...younger, game: dealtGame([younger.ownerId]) },
      [{ type: 'gameStarted', playerIds: [younger.ownerId] }],
      younger.createdAt + 1_000,
    );
    const client = await ctx.pool.connect();
    try {
      await client.query('BEGIN');
      await ctx.server.analytics.closeRoom(
        client,
        oldPlayed,
        new Date(now.getTime() - 365 * dayMs - 1),
      );
      await ctx.server.analytics.closeRoom(client, boundary, new Date(now.getTime() - 365 * dayMs));
      await ctx.server.analytics.closeRoom(
        client,
        youngerPlayed,
        new Date(now.getTime() - 364 * dayMs),
      );
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    const removed = await ctx.server.analytics.purgeExpired(now, 365);
    expect(removed).toBeGreaterThanOrEqual(1);
    const surviving = await ctx.pool.query<{ room_id: string }>(
      'SELECT room_id FROM analytics_rooms WHERE room_id = ANY($1::uuid[])',
      [[old.id, boundary.id, younger.id, fresh.id]],
    );
    expect(surviving.rows.map((row) => row.room_id).sort()).toEqual(
      [boundary.id, younger.id, fresh.id].sort(),
    );
    const games = await ctx.pool.query<{ room_id: string }>(
      'SELECT room_id FROM analytics_games WHERE room_id = ANY($1::uuid[])',
      [[old.id, younger.id]],
    );
    expect(games.rows.map((row) => row.room_id)).toEqual([younger.id]);
  });

  it('keeps analytics when the room row is deleted and does not abandon a lobby', async () => {
    const room = lobby(Date.parse('2099-05-04T00:00:00.000Z'));
    expect(await store.insert(room)).toBe(true);
    const started = await commit(
      room,
      { ...room, game: dealtGame([room.ownerId]) },
      [{ type: 'gameStarted', playerIds: [room.ownerId] }],
      room.createdAt + 5_000,
    );
    await store.deleteRoom(started, new Date(room.createdAt + 90_000));
    const gone = await ctx.pool.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM rooms WHERE id = $1',
      [room.id],
    );
    const game = await ctx.pool.query<{ outcome: string; duration_ms: string }>(
      'SELECT outcome, duration_ms FROM analytics_games WHERE room_id = $1',
      [room.id],
    );
    expect(gone.rows[0]?.count).toBe(0);
    expect(game.rows[0]?.outcome).toBe('abandoned');
    expect(Number(game.rows[0]?.duration_ms)).toBe(85_000);

    const quiet = lobby(Date.parse('2099-05-05T00:00:00.000Z'));
    expect(await store.insert(quiet)).toBe(true);
    await store.deleteRoom(quiet, new Date(quiet.createdAt + 1_000));
    const abandoned = await ctx.pool.query<{
      games: number;
      abandoned: number;
      closed: Date | null;
    }>(
      `SELECT games_started AS games, games_abandoned AS abandoned, closed_at AS closed
       FROM analytics_rooms WHERE room_id = $1`,
      [quiet.id],
    );
    expect(abandoned.rows[0]).toMatchObject({ games: 0, abandoned: 0 });
    expect(abandoned.rows[0]?.closed).not.toBeNull();
  });
});

describe('analytics through the live server', () => {
  it('tracks milestones, pending members, reconnects, and rejected commands once', async () => {
    const before = await reportCounts();
    const owner = await TestClient.connect(ctx.url);
    const session = await owner.create(NICK);
    const roomId = ctx.server.manager.snapshot(session.roomCode)?.id;
    if (roomId === undefined) throw new Error('missing room');
    const created = await roomRow(roomId);
    expect(created).toMatchObject({ mode: 'multiplayer', peak_seated_humans: 1, games_started: 0 });

    const guest = await TestClient.connect(ctx.url);
    expect(await guest.join(session.roomCode, 'Konuk')).toMatchObject({ ok: true });
    await owner.until(
      () => owner.room?.members.some((member) => member.role === 'pending') === true,
    );
    expect((await roomRow(roomId)).peak_seated_humans).toBe(1);
    expect((await roomRow(roomId)).reached_two_humans_at).toBeNull();

    await owner.must('room:approve', { playerId: guest.id });
    await guest.until(
      () => guest.room?.members.every((member) => member.role === 'player') === true,
    );
    expect((await roomRow(roomId)).peak_seated_humans).toBe(2);
    expect((await roomRow(roomId)).reached_two_humans_at).not.toBeNull();

    expect(await guest.send('game:start', {})).toMatchObject({ ok: false, errorCode: 'NOT_OWNER' });
    expect((await roomRow(roomId)).games_started).toBe(0);

    const commandId = randomUUID();
    const timers = { normalTurnMs: 25_000, reactionMs: null, evaluationMs: null };
    const settingsVersion = owner.room?.version ?? 0;
    const acceptedBefore = ctx.server.metrics.snapshot(ctx.pool, ctx.server.manager.presence())
      .commands.accepted;
    expect(
      await owner.send(
        'room:updateSettings',
        { timers },
        { commandId, expectedVersion: settingsVersion },
      ),
    ).toMatchObject({ ok: true });
    expect(
      await owner.send(
        'room:updateSettings',
        { timers },
        { commandId, expectedVersion: settingsVersion },
      ),
    ).toMatchObject({ ok: true });
    const acceptedAfter = ctx.server.metrics.snapshot(ctx.pool, ctx.server.manager.presence())
      .commands.accepted;
    expect(acceptedAfter).toBe(acceptedBefore + 1);
    expect(
      await owner.send(
        'room:updateSettings',
        { timers: { normalTurnMs: 40_000, reactionMs: null, evaluationMs: null } },
        { expectedVersion: 1 },
      ),
    ).toMatchObject({ ok: false, errorCode: 'STALE_VERSION' });
    expect((await roomRow(roomId)).games_started).toBe(0);

    await owner.must('game:start', {});
    await owner.until(() => owner.publicState !== null);
    const game = await ctx.pool.query<{ human_count: number; outcome: string | null }>(
      'SELECT human_count, outcome FROM analytics_games WHERE room_id = $1',
      [roomId],
    );
    expect(game.rows).toEqual([expect.objectContaining({ human_count: 2, outcome: null })]);

    const late = await TestClient.connect(ctx.url);
    expect(await late.join(session.roomCode, 'Geç')).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.members.some((member) => member.id === late.id) === true);
    await owner.must('room:approve', { playerId: late.id });
    expect((await roomRow(roomId)).peak_seated_humans).toBe(3);
    const peak = await ctx.pool.query<{ peak_players: number }>(
      'SELECT peak_players FROM analytics_games WHERE room_id = $1',
      [roomId],
    );
    expect(peak.rows[0]?.peak_players).toBe(2);

    owner.close();
    const resumed = await TestClient.connect(ctx.url);
    expect(await resumed.resume(session.roomCode, session.token)).toMatchObject({ ok: true });
    expect((await roomRow(roomId)).peak_seated_humans).toBe(3);
    expect(await resumed.resume(session.roomCode, 'not-a-token')).toMatchObject({ ok: false });
    const metrics = ctx.server.metrics.snapshot(ctx.pool, ctx.server.manager.presence());
    expect(metrics.reconnects.successes).toBeGreaterThanOrEqual(1);
    expect(metrics.reconnects.failures).toBeGreaterThanOrEqual(1);
    expect(metrics.connectedHumanPlayers).toBeGreaterThanOrEqual(1);
    expect(metrics.latency.count).toBeGreaterThan(0);
    expect(metrics.latency.p50Ms).not.toBeNull();
    expect(metrics.serviceAvailabilityPercent).toBeNull();

    const after = await reportCounts();
    expect(after.rooms).toBe(before.rooms + 1);
    expect(after.games).toBe(before.games + 1);
    closeAll([guest, late, resumed]);
  });

  it('stores the chosen catalog comment and leaves a disconnect unfinished', async () => {
    const clients = await startedGame(ctx.url, 2);
    const [owner, other] = clients;
    if (owner === undefined || other === undefined || owner.session === null)
      throw new Error('setup');
    const roomId = ctx.server.manager.snapshot(owner.session.roomCode)?.id;
    if (roomId === undefined) throw new Error('missing room');
    await submitAround(clients);
    const winning = owner.publicState?.revealedEntries[0]?.cards[0];
    const otherCard = owner.publicState?.revealedEntries[1]?.cards[0];
    if (winning === undefined) throw new Error('no comment');
    await owner.must('game:chooseWinner', { commentInstanceId: winning.instanceId });
    const wins = await ctx.pool.query<{ content_id: string; custom: boolean }>(
      `SELECT content_id, custom FROM analytics_comment_wins w
       JOIN analytics_games g ON g.game_id = w.game_id WHERE g.room_id = $1`,
      [roomId],
    );
    expect(wins.rows).toEqual([{ content_id: winning.contentId, custom: false }]);
    if (otherCard !== undefined && otherCard.contentId !== winning.contentId) {
      expect(wins.rows.some((row) => row.content_id === otherCard.contentId)).toBe(false);
    }
    other.close();
    const outcome = await ctx.pool.query<{ outcome: string | null }>(
      'SELECT outcome FROM analytics_games WHERE room_id = $1',
      [roomId],
    );
    expect(outcome.rows[0]?.outcome).toBeNull();
    closeAll(clients);
  });

  it('counts a solo room apart from multiplayer size and keeps bots out of the human peak', async () => {
    const human = await TestClient.connect(ctx.url);
    const ack = await human.socket.emitWithAck('room:createSolo', {
      nickname: 'Ada',
      botCount: 2,
      difficulty: 'hard',
      speed: 'slow',
      timers: { normalTurnMs: null, reactionMs: 10_000, evaluationMs: null },
    });
    if (!ack.ok) throw new Error(ack.errorCode);
    const roomId = ctx.server.manager.snapshot(ack.roomCode)?.id;
    if (roomId === undefined) throw new Error('missing room');
    const row = await roomRow(roomId);
    expect(row).toMatchObject({
      mode: 'single',
      peak_seated_humans: 1,
      solo_bot_count: 2,
      solo_difficulty: 'hard',
      solo_speed: 'slow',
      games_started: 1,
    });
    const game = await ctx.pool.query<{
      human_count: number;
      bot_count: number;
      reaction_timer_ms: number;
    }>('SELECT human_count, bot_count, reaction_timer_ms FROM analytics_games WHERE room_id = $1', [
      roomId,
    ]);
    expect(game.rows[0]).toMatchObject({ human_count: 1, bot_count: 2, reaction_timer_ms: 10_000 });
    human.close();
    expect(
      (
        await ctx.pool.query<{ outcome: string | null }>(
          'SELECT outcome FROM analytics_games WHERE room_id = $1',
          [roomId],
        )
      ).rows[0]?.outcome,
    ).toBeNull();
  });

  it('starts a rematch in the same room after a completed game', async () => {
    const clients = await startedGame(ctx.url, 3);
    const [owner, second, third] = clients;
    if (!owner?.session || !second || !third) throw new Error('setup');
    const roomId = ctx.server.manager.snapshot(owner.session.roomCode)?.id;
    if (roomId === undefined) throw new Error('missing room');
    const left = await third.send('room:leave', {});
    if (!left.ok) throw new Error(left.errorCode);
    await sync([owner, second], left.version);
    expect(await second.send('room:leave', {})).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.status === 'finished');
    const newcomer = await TestClient.connect(ctx.url);
    expect(await newcomer.join(owner.session.roomCode, 'Yeni')).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.members.length === 2);
    await owner.must('room:approve', { playerId: newcomer.id });
    await owner.must('game:rematch', {});
    await owner.until(
      () => owner.publicState?.phase === 'TURN' && owner.room?.status === 'playing',
    );
    const summary = await ctx.pool.query<{ games_started: number; games_completed: number }>(
      'SELECT games_started, games_completed FROM analytics_rooms WHERE room_id = $1',
      [roomId],
    );
    const games = await ctx.pool.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM analytics_games WHERE room_id = $1',
      [roomId],
    );
    expect(summary.rows[0]).toMatchObject({ games_started: 2, games_completed: 1 });
    expect(games.rows[0]?.count).toBe(2);
    closeAll([...clients, newcomer]);
  });

  it('does not expose analytics over HTTP and does not store private column names', async () => {
    const columns = await ctx.pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name LIKE 'analytics_%'`,
    );
    const names = columns.rows.map((row) => row.column_name);
    for (const name of names) {
      expect(name).not.toMatch(
        /nickname|token|email|snapshot|password|keyboard_text|ip_address|^code$/,
      );
    }
    const health = await fetch(`http://127.0.0.1:${String(ctx.server.port)}/health`);
    expect(health.status).toBe(200);
    const hidden = await fetch(`http://127.0.0.1:${String(ctx.server.port)}/analytics`);
    expect(hidden.status).not.toBe(200);
    await hidden.text();
  });

  it('does not abandon a game on shutdown, and does abandon one only when the room is deleted', async () => {
    const clock = { offset: 0 };
    const first = await startTestServer({ roomTtlMs: 1_000 }, { pool: ctx.pool, clock });
    const owner = await TestClient.connect(first.url);
    const session = await owner.create('Kapanış');
    const guest = await TestClient.connect(first.url);
    expect(await guest.join(session.roomCode, 'Konuk')).toMatchObject({ ok: true });
    await owner.until(() => owner.room?.members.length === 2);
    await owner.must('room:approve', { playerId: guest.id });
    await owner.must('game:start', {});
    const roomId = first.server.manager.snapshot(session.roomCode)?.id;
    if (roomId === undefined) throw new Error('missing room');
    closeAll([owner, guest]);
    await first.server.close();
    const parked = await ctx.pool.query<{ outcome: string | null }>(
      'SELECT outcome FROM analytics_games WHERE room_id = $1',
      [roomId],
    );
    expect(parked.rows[0]?.outcome).toBeNull();

    const sweep = await startTestServer({ roomTtlMs: 1_000 }, { pool: ctx.pool, clock });
    const lobbyOwner = await TestClient.connect(sweep.url);
    const lobbySession = await lobbyOwner.create('Lobi');
    const lobbyId = sweep.server.manager.snapshot(lobbySession.roomCode)?.id;
    const player = await TestClient.connect(sweep.url);
    const playing = await player.create('Oyun');
    const mate = await TestClient.connect(sweep.url);
    expect(await mate.join(playing.roomCode, 'Eş')).toMatchObject({ ok: true });
    await player.until(() => player.room?.members.length === 2);
    await player.must('room:approve', { playerId: mate.id });
    await player.must('game:start', {});
    const playingId = sweep.server.manager.snapshot(playing.roomCode)?.id;
    if (lobbyId === undefined || playingId === undefined) throw new Error('missing room');
    closeAll([lobbyOwner, player, mate]);
    await waitFor(async () => {
      const rows = await ctx.pool.query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM rooms WHERE id = ANY($1::uuid[]) AND empty_since IS NOT NULL',
        [[lobbyId, playingId]],
      );
      return rows.rows[0]?.count === 2;
    });
    clock.offset += 5_000;
    expect(await sweep.server.manager.sweep()).toBeGreaterThanOrEqual(1);
    const lobbyAnalytics = await ctx.pool.query<{ games: number; abandoned: number }>(
      'SELECT games_started AS games, games_abandoned AS abandoned FROM analytics_rooms WHERE room_id = $1',
      [lobbyId],
    );
    const playingAnalytics = await ctx.pool.query<{ outcome: string }>(
      'SELECT outcome FROM analytics_games WHERE room_id = $1',
      [playingId],
    );
    const stillThere = await ctx.pool.query('SELECT id FROM rooms WHERE id = ANY($1::uuid[])', [
      [lobbyId, playingId],
    ]);
    expect(stillThere.rows).toEqual([]);
    expect(lobbyAnalytics.rows[0]).toMatchObject({ games: 0, abandoned: 0 });
    expect(playingAnalytics.rows[0]?.outcome).toBe('abandoned');
    await sweep.server.close();
  });
});

async function roomRow(roomId: string): Promise<Record<string, unknown>> {
  const result = await ctx.pool.query<Record<string, unknown>>(
    'SELECT * FROM analytics_rooms WHERE room_id = $1',
    [roomId],
  );
  const row = result.rows[0];
  if (row === undefined) throw new Error('missing analytics room');
  return row;
}

async function reportCounts(): Promise<{ rooms: number; games: number }> {
  const rooms = await ctx.pool.query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM analytics_rooms',
  );
  const games = await ctx.pool.query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM analytics_games',
  );
  return { rooms: rooms.rows[0]?.count ?? 0, games: games.rows[0]?.count ?? 0 };
}

async function submitAround(clients: TestClient[]): Promise<void> {
  for (let step = 0; step < 8; step += 1) {
    const table = clients[0]?.publicState;
    if (table?.phase !== 'TURN') return;
    const player = clients.find((client) => client.id === table.currentPlayerId);
    if (player === undefined) throw new Error('no current player');
    const comment = player.privateState?.hand.find((card) => card.kind === 'comment');
    if (comment === undefined) throw new Error('no comment');
    await sync(
      clients,
      await player.must('game:playComment', { instanceIds: [comment.instanceId] }),
    );
  }
  throw new Error('submissions did not finish');
}

async function waitFor(predicate: () => Promise<boolean>): Promise<void> {
  const started = Date.now();
  while (!(await predicate())) {
    if (Date.now() - started > 3_000) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
