import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_VOTERS,
  V1_SNAPSHOT_SCHEMA,
  createGame,
  reduce,
  shiftClocks,
  type AwaitKind,
  type ContentCatalog,
  type EvaluationMode,
  type GameCommand,
  type GameEvent,
  type TimerSettings,
} from '@son-yorum/engine';
import {
  nicknameKey,
  type BotDifficulty,
  type BotSpeed,
  type DeckLanguage,
  type ErrorCode,
} from '@son-yorum/shared';
import { roomStatus, type Member, type RoomSnapshot } from './types.js';

export interface LogicContext {
  now: number;
  /** Members with at least one live connection. */
  connectedIds: ReadonlySet<string>;
}

export type LogicResult =
  | {
      ok: true;
      room: RoomSnapshot;
      events: GameEvent[];
      /** Members removed from the room whose connections must be told and dropped. */
      removedMemberIds: string[];
      removedReason: 'rejected' | 'removed';
      deleteRoom: boolean;
    }
  | { ok: false; errorCode: ErrorCode };

const DEFAULT_TIMERS: TimerSettings = {
  normalTurnMs: null,
  reactionMs: null,
  evaluationMs: null,
};
const MAX_PENDING_REQUESTS = 16;

function fail(errorCode: ErrorCode): LogicResult {
  return { ok: false, errorCode };
}

function done(
  room: RoomSnapshot,
  events: GameEvent[] = [],
  removedMemberIds: string[] = [],
): Extract<LogicResult, { ok: true }> {
  return {
    ok: true,
    room,
    events,
    removedMemberIds,
    removedReason: 'removed',
    deleteRoom: false,
  };
}

function clone(room: RoomSnapshot): RoomSnapshot {
  return structuredClone(room);
}

function member(room: RoomSnapshot, id: string): Member | undefined {
  return room.members.find((m) => m.id === id);
}

function players(room: RoomSnapshot): Member[] {
  return room.members.filter((m) => m.role === 'player').sort((a, b) => a.joinOrder - b.joinOrder);
}

/** Human members with the player role. Bots and pending requests never vote. */
function humanIds(room: RoomSnapshot): Set<string> {
  return new Set(
    room.members.filter((m) => m.role === 'player' && m.bot === undefined).map((m) => m.id),
  );
}

export function evaluationModeOf(room: RoomSnapshot): EvaluationMode {
  return room.settings.evaluationMode === 'vote' ? 'vote' : 'host';
}

function voting(room: RoomSnapshot): boolean {
  return room.game?.phase === 'EVALUATION' && room.game.vote?.stage === 'voting';
}

function isOwner(room: RoomSnapshot, actorId: string): boolean {
  return room.ownerId === actorId && member(room, actorId) !== undefined;
}

function engineStatus(
  room: RoomSnapshot,
  id: string,
): 'active' | 'finished' | 'left' | 'queued' | null {
  const game = room.game;
  if (game === null) return null;
  const player = game.players[id];
  if (player) return player.status;
  return game.pendingJoins.some((join) => join.id === id) ? 'queued' : null;
}

export function createRoom(input: {
  id: string;
  code: string;
  ownerId: string;
  nickname: string;
  tokenHash: string;
  now: number;
  deckLanguage?: DeckLanguage | undefined;
}): RoomSnapshot {
  return {
    schemaVersion: V1_SNAPSHOT_SCHEMA,
    id: input.id,
    code: input.code,
    version: 1,
    ownerId: input.ownerId,
    mode: 'multiplayer',
    settings: {
      timers: { ...DEFAULT_TIMERS },
      ...(input.deckLanguage === undefined ? {} : { deckLanguage: input.deckLanguage }),
    },
    members: [
      {
        id: input.ownerId,
        nickname: input.nickname,
        joinOrder: 0,
        role: 'player',
        tokenHash: input.tokenHash,
      },
    ],
    nextJoinOrder: 1,
    game: null,
    createdAt: input.now,
  };
}

export interface SoloBotInput {
  id: string;
  nickname: string;
  tokenHash: string;
  difficulty: BotDifficulty;
  speed: BotSpeed;
}

/** A private room whose other seats are bots. External joins are refused. */
export function createSoloRoom(input: {
  id: string;
  code: string;
  ownerId: string;
  nickname: string;
  tokenHash: string;
  now: number;
  timers: TimerSettings;
  // Required, so a caller cannot drop a chosen setting unnoticed.
  startingComments: number | undefined;
  deckLanguage: DeckLanguage | undefined;
  capsOnly: boolean | undefined;
  bots: SoloBotInput[];
}): RoomSnapshot {
  const room = createRoom(input);
  room.mode = 'single';
  room.settings = {
    ...room.settings,
    timers: { ...input.timers },
    ...(input.startingComments === undefined ? {} : { startingComments: input.startingComments }),
    ...(input.capsOnly === undefined ? {} : { capsOnly: input.capsOnly }),
  };
  for (const bot of input.bots) {
    room.members.push({
      id: bot.id,
      nickname: bot.nickname,
      joinOrder: room.nextJoinOrder,
      role: 'player',
      tokenHash: bot.tokenHash,
      bot: { difficulty: bot.difficulty, speed: bot.speed },
    });
    room.nextJoinOrder += 1;
  }
  return room;
}

function isSingle(room: RoomSnapshot): boolean {
  return room.mode === 'single';
}

function nicknameTaken(room: RoomSnapshot, nickname: string): boolean {
  const key = nicknameKey(nickname);
  const inRoom = room.members.some((m) => nicknameKey(m.nickname) === key);
  const inGame = Object.values(room.game?.players ?? {}).some(
    (p) => p.status !== 'left' && nicknameKey(p.nickname) === key,
  );
  return inRoom || inGame;
}

/** Seats taken by approved players, counting the ones who already left the game as free. */
function seatedCount(room: RoomSnapshot): number {
  return players(room).length;
}

export function requestJoin(
  room: RoomSnapshot,
  input: { memberId: string; nickname: string; tokenHash: string },
): LogicResult {
  if (isSingle(room)) return fail('SOLO_PRIVATE');
  if (room.game && room.game.phase !== 'FINISHED' && room.game.rankings.length > 0) {
    return fail('JOIN_CLOSED');
  }
  if (nicknameTaken(room, input.nickname)) return fail('NICKNAME_TAKEN');
  const pending = room.members.filter((m) => m.role === 'pending').length;
  if (seatedCount(room) >= MAX_PLAYERS || pending >= MAX_PENDING_REQUESTS) {
    return fail('ROOM_FULL');
  }
  const next = clone(room);
  next.members.push({
    id: input.memberId,
    nickname: input.nickname,
    joinOrder: next.nextJoinOrder,
    role: 'pending',
    tokenHash: input.tokenHash,
  });
  next.nextJoinOrder += 1;
  return done(next);
}

function applyEngine(
  room: RoomSnapshot,
  command: GameCommand,
  now: number,
  connectedIds?: ReadonlySet<string>,
): LogicResult {
  if (room.game === null) return fail('GAME_NOT_RUNNING');
  const voterIds = humanIds(room);
  const result = reduce(
    room.game,
    command,
    connectedIds === undefined ? { now, voterIds } : { now, connectedIds, voterIds },
  );
  if (!result.ok) return fail(result.error.code);
  const next = clone(room);
  next.game = result.state;
  return done(next, result.events);
}

export function approve(room: RoomSnapshot, actorId: string, playerId: string, now: number) {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  const target = member(room, playerId);
  if (target?.role !== 'pending') return fail('UNKNOWN_MEMBER');
  if (seatedCount(room) >= MAX_PLAYERS) return fail('ROOM_FULL');
  let base: LogicResult = done(clone(room));
  if (roomStatus(room) === 'playing') {
    base = applyEngine(
      room,
      { type: 'approveJoin', actorId, playerId, nickname: target.nickname },
      now,
    );
    if (!base.ok) return base;
  }
  const approved = member(base.room, playerId);
  if (approved) approved.role = 'player';
  return base;
}

export function reject(room: RoomSnapshot, actorId: string, playerId: string): LogicResult {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  if (member(room, playerId)?.role !== 'pending') return fail('UNKNOWN_MEMBER');
  const next = clone(room);
  next.members = next.members.filter((m) => m.id !== playerId);
  return { ...done(next, [], [playerId]), removedReason: 'rejected' };
}

/**
 * Picks who takes over the room: the earliest-joined connected active player, otherwise a
 * connected spectator. With `allowOffline`, offline players are a last resort.
 */
export function pickNewOwner(
  room: RoomSnapshot,
  connectedIds: ReadonlySet<string>,
  excludeId: string,
  allowOffline: boolean,
): string | null {
  const candidates = players(room).filter((m) => m.id !== excludeId && m.bot === undefined);
  const status = (m: Member) => engineStatus(room, m.id);
  const isPlaying = (m: Member) =>
    room.game === null || roomStatus(room) === 'finished' || status(m) === 'active';
  const isSpectator = (m: Member) => status(m) === 'finished';
  const tiers = [
    candidates.filter((m) => connectedIds.has(m.id) && isPlaying(m)),
    candidates.filter((m) => connectedIds.has(m.id) && isSpectator(m)),
    ...(allowOffline ? [candidates.filter(isPlaying), candidates.filter(isSpectator)] : []),
  ];
  return tiers.find((tier) => tier.length > 0)?.[0]?.id ?? null;
}

function setOwner(room: RoomSnapshot, newOwnerId: string, now: number): LogicResult {
  const status = engineStatus(room, newOwnerId);
  if (room.game && status !== null && status !== 'queued' && status !== 'left') {
    const result = applyEngine(
      room,
      { type: 'transferOwner', actorId: room.ownerId, newOwnerId },
      now,
    );
    if (!result.ok) return result;
    result.room.ownerId = newOwnerId;
    return result;
  }
  if (room.game && roomStatus(room) === 'playing') return fail('INVALID_TARGET');
  const next = clone(room);
  next.ownerId = newOwnerId;
  if (next.game) next.game.ownerId = newOwnerId;
  return done(next, [{ type: 'ownerChanged', ownerId: newOwnerId }]);
}

export function transferOwner(
  room: RoomSnapshot,
  actorId: string,
  newOwnerId: string,
  now: number,
): LogicResult {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  if (newOwnerId === actorId || member(room, newOwnerId)?.role !== 'player') {
    return fail('UNKNOWN_MEMBER');
  }
  return setOwner(room, newOwnerId, now);
}

/** Automatic owner change after the owner has been away for the grace period. */
export function autoTransferOwner(room: RoomSnapshot, context: LogicContext): LogicResult {
  const newOwnerId = pickNewOwner(room, context.connectedIds, room.ownerId, false);
  if (newOwnerId === null) return fail('UNKNOWN_MEMBER');
  return setOwner(room, newOwnerId, context.now);
}

export function leave(room: RoomSnapshot, actorId: string, context: LogicContext): LogicResult {
  const leaver = member(room, actorId);
  if (leaver === undefined) return fail('UNKNOWN_MEMBER');
  if (isSingle(room)) {
    if (actorId !== room.ownerId) return fail('NOT_OWNER');
    const next = clone(room);
    next.members = next.members.filter((m) => m.id !== actorId);
    return { ...done(next, [], [actorId]), deleteRoom: true };
  }

  let current: RoomSnapshot = room;
  let events: GameEvent[] = [];
  if (leaver.role === 'player' && room.ownerId === actorId) {
    const newOwnerId = pickNewOwner(room, context.connectedIds, actorId, true);
    if (newOwnerId !== null) {
      const transferred = setOwner(room, newOwnerId, context.now);
      if (!transferred.ok) return transferred;
      current = transferred.room;
      events = transferred.events;
    }
  }

  const status = engineStatus(current, actorId);
  if (roomStatus(current) === 'playing' && (status === 'active' || status === 'queued')) {
    const left = applyEngine(
      current,
      { type: 'leaveGame', actorId },
      context.now,
      context.connectedIds,
    );
    if (!left.ok) return left;
    current = left.room;
    events = [...events, ...left.events];
  }

  let next = clone(current);
  next.members = next.members.filter((m) => m.id !== actorId);
  if (voting(next) && players(next).length > 0) {
    // A finished player leaving the room is not an engine event, so re-check the vote here.
    const synced = syncVote(next, context.now, context.connectedIds);
    if (synced.ok) {
      next = synced.room;
      events = [...events, ...synced.events];
    }
  }
  const result = done(next, events, [actorId]);
  if (players(next).length === 0) result.deleteRoom = true;
  return result;
}

export function updateSettings(
  room: RoomSnapshot,
  actorId: string,
  timers: TimerSettings,
  changes: {
    evaluationMode?: EvaluationMode | undefined;
    startingComments?: number | undefined;
    deckLanguage?: DeckLanguage | undefined;
    capsOnly?: boolean | undefined;
  } = {},
): LogicResult {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  if (roomStatus(room) === 'playing') return fail('NOT_IN_LOBBY');
  if (changes.evaluationMode === 'vote' && isSingle(room)) return fail('SOLO_PRIVATE');
  const next = clone(room);
  const mode = changes.evaluationMode ?? room.settings.evaluationMode;
  const comments = changes.startingComments ?? room.settings.startingComments;
  const language = changes.deckLanguage ?? room.settings.deckLanguage;
  const caps = changes.capsOnly ?? room.settings.capsOnly;
  next.settings = {
    timers: { ...timers },
    ...(mode === undefined ? {} : { evaluationMode: mode }),
    ...(comments === undefined ? {} : { startingComments: comments }),
    ...(language === undefined ? {} : { deckLanguage: language }),
    ...(caps === undefined ? {} : { capsOnly: caps }),
  };
  return done(next);
}

function newGame(
  room: RoomSnapshot,
  actorId: string,
  seed: number,
  catalog: ContentCatalog,
  now: number,
  connectedIds: ReadonlySet<string>,
): LogicResult {
  const seated = players(room);
  if (seated.length < MIN_PLAYERS) return fail('NOT_ENOUGH_PLAYERS');
  if (seated.length > MAX_PLAYERS) return fail('ROOM_FULL');
  const mode = isSingle(room) ? 'host' : evaluationModeOf(room);
  if (mode === 'vote') {
    const connectedHumans = seated.filter((m) => m.bot === undefined && connectedIds.has(m.id));
    if (connectedHumans.length < MIN_VOTERS) return fail('NOT_ENOUGH_VOTERS');
  }
  const result = createGame(
    {
      players: seated.map((m) => ({ id: m.id, nickname: m.nickname })),
      ownerId: actorId,
      catalog,
      seed,
      timers: room.settings.timers,
      matchMode: isSingle(room) ? 'single' : 'multiplayer',
      ...(isSingle(room) ? { humanId: room.ownerId } : {}),
      evaluationMode: mode,
      ...(room.settings.startingComments === undefined
        ? {}
        : { startingComments: room.settings.startingComments }),
      capsOnly: room.settings.capsOnly === true,
    },
    { now },
  );
  if (!result.ok) return fail(result.error.code);
  const next = clone(room);
  next.game = result.state;
  delete next.hostPausedAt;
  return done(next, result.events);
}

export function startGame(
  room: RoomSnapshot,
  actorId: string,
  seed: number,
  catalog: ContentCatalog,
  now: number,
  connectedIds: ReadonlySet<string> = new Set(),
): LogicResult {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  if (room.game !== null) return fail('NOT_IN_LOBBY');
  return newGame(room, actorId, seed, catalog, now, connectedIds);
}

/** A rematch is a fresh game: voting state is not carried over, settings are. */
export function rematch(
  room: RoomSnapshot,
  actorId: string,
  seed: number,
  catalog: ContentCatalog,
  now: number,
  connectedIds: ReadonlySet<string> = new Set(),
): LogicResult {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  if (roomStatus(room) !== 'finished') return fail('GAME_NOT_FINISHED');
  return newGame(room, actorId, seed, catalog, now, connectedIds);
}

/** A player's game command; the engine does all rule checks. */
export function gameCommand(
  room: RoomSnapshot,
  command: GameCommand,
  now: number,
  connectedIds: ReadonlySet<string>,
): LogicResult {
  if (roomStatus(room) !== 'playing') return fail('GAME_NOT_RUNNING');
  if (member(room, command.actorId)?.role !== 'player') return fail('NOT_A_PLAYER');
  if (room.hostPausedAt !== undefined) return fail('GAME_PAUSED');
  return applyEngine(room, command, now, connectedIds);
}

export function autoAct(
  room: RoomSnapshot,
  playerId: string,
  kind: AwaitKind,
  now: number,
  connectedIds: ReadonlySet<string>,
): LogicResult {
  if (roomStatus(room) !== 'playing') return fail('GAME_NOT_RUNNING');
  if (room.hostPausedAt !== undefined) return fail('GAME_PAUSED');
  return applyEngine(room, { type: 'autoAct', actorId: playerId, kind }, now, connectedIds);
}

/** Closes the vote when every connected voter has voted. NOTHING_TO_DO otherwise. */
export function syncVote(
  room: RoomSnapshot,
  now: number,
  connectedIds: ReadonlySet<string>,
): LogicResult {
  if (roomStatus(room) !== 'playing' || !voting(room)) return fail('NOTHING_TO_DO');
  if (room.hostPausedAt !== undefined) return fail('NOTHING_TO_DO');
  return applyEngine(room, { type: 'syncVote', actorId: room.ownerId }, now, connectedIds);
}

export function connectionLapsed(
  room: RoomSnapshot,
  playerId: string,
  now: number,
  connectedIds: ReadonlySet<string>,
): LogicResult {
  if (roomStatus(room) !== 'playing') return fail('GAME_NOT_RUNNING');
  if (room.hostPausedAt !== undefined) return fail('GAME_PAUSED');
  return applyEngine(room, { type: 'connectionLapsed', actorId: playerId }, now, connectedIds);
}

export function playerReconnected(
  room: RoomSnapshot,
  playerId: string,
  restore: boolean,
  now: number,
  connectedIds: ReadonlySet<string>,
): LogicResult {
  if (roomStatus(room) !== 'playing' || room.game === null) return done(clone(room));
  if (room.game.players[playerId] === undefined) return done(clone(room));
  return applyEngine(room, { type: 'reconnect', actorId: playerId, restore }, now, connectedIds);
}

/**
 * The host stops or resumes a running game. `resumedAfterMs` is how long play was frozen;
 * the manager passes 0 when play stays paused for another reason (too few connected players).
 */
export function setHostPause(
  room: RoomSnapshot,
  actorId: string,
  paused: boolean,
  resumedAfterMs: number,
  now: number,
): LogicResult {
  if (!isOwner(room, actorId)) return fail('NOT_OWNER');
  if (roomStatus(room) !== 'playing' || room.game === null) return fail('GAME_NOT_RUNNING');
  if ((room.hostPausedAt !== undefined) === paused) return fail('NOTHING_TO_DO');
  const next = clone(room);
  if (paused) {
    next.hostPausedAt = now;
  } else {
    delete next.hostPausedAt;
    if (resumedAfterMs > 0 && next.game !== null) shiftClocks(next.game, resumedAfterMs);
  }
  return done(next);
}

/** Moves every running clock forward by a paused interval. */
export function resumeAfterPause(room: RoomSnapshot, pausedMs: number): LogicResult {
  const next = clone(room);
  if (pausedMs > 0 && next.game !== null && roomStatus(next) === 'playing') {
    shiftClocks(next.game, pausedMs);
  }
  return done(next);
}
