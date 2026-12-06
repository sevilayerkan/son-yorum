import {
  autoActionFor,
  awaitedActions,
  toPrivateView,
  type ContentCatalog,
  type GameCommand,
  type GameEvent,
} from '@son-yorum/engine';
import type {
  Ack,
  ErrorCode,
  MutationAck,
  MutationEnvelope,
  MutationEvent,
  MutationPayload,
  ServerToClientEvents,
  SessionInfo,
} from '@son-yorum/shared';
import type { ServerConfig } from '../config.js';
import { VersionConflictError, type RoomStore } from '../persistence/store.js';
import {
  generateId,
  generateRoomCode,
  generateSeed,
  generateToken,
  hashToken,
  tokenMatches,
} from '../security/tokens.js';
import * as logic from './logic.js';
import { publicGameMessage, roomView, timerFor } from './projection.js';
import { roomStatus, type RoomSnapshot } from './types.js';

export interface Session {
  roomId: string;
  memberId: string;
}

/** Delivery of server events to individual connections, implemented by the transport. */
export interface ClientChannel {
  emit<E extends keyof ServerToClientEvents>(
    socketId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void;
  /** Tells the connection it no longer belongs to the room and forgets its session. */
  detach(socketId: string, reason: 'rejected' | 'removed' | 'expired'): void;
}

export interface ManagerDeps {
  store: RoomStore;
  channel: ClientChannel;
  config: ServerConfig;
  catalog: ContentCatalog;
  now?: () => number;
  seed?: () => number;
}

interface Runtime {
  room: RoomSnapshot;
  queue: Promise<void>;
  sockets: Map<string, Set<string>>;
  disconnectedAt: Map<string, number>;
  /** When the last connection left; persisted through rooms.empty_since. */
  pausedAt: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  closed: boolean;
}

type ScheduledAction =
  { kind: 'autoAct'; playerId: string; at: number } | { kind: 'transferOwner'; at: number };

const MAX_SYSTEM_ACTIONS_PER_TICK = 64;

export class RoomManager {
  private readonly rooms = new Map<string, Runtime>();
  private readonly codeToId = new Map<string, string>();
  private readonly loading = new Map<string, Promise<Runtime | null>>();
  private readonly now: () => number;
  private readonly seed: () => number;

  constructor(private readonly deps: ManagerDeps) {
    this.now = deps.now ?? Date.now;
    this.seed = deps.seed ?? generateSeed;
  }

  // ---------------------------------------------------------------- sessions

  async create(
    socketId: string,
    nickname: string,
  ): Promise<{ ack: Ack<SessionInfo>; session?: Session }> {
    const memberId = generateId();
    const token = generateToken();
    for (let attempt = 0; attempt < 10; attempt++) {
      const room = logic.createRoom({
        id: generateId(),
        code: generateRoomCode(),
        ownerId: memberId,
        nickname,
        tokenHash: hashToken(token),
        now: this.now(),
      });
      if (!(await this.deps.store.insert(room))) continue;
      const runtime = this.register(room, false);
      this.bind(runtime, memberId, socketId);
      this.sendFullState(runtime, memberId, socketId);
      return {
        ack: { ok: true, roomCode: room.code, playerId: memberId, token, role: 'player' },
        session: { roomId: room.id, memberId },
      };
    }
    return { ack: { ok: false, errorCode: 'INTERNAL_ERROR' } };
  }

  async join(
    socketId: string,
    code: string,
    nickname: string,
  ): Promise<{ ack: Ack<SessionInfo>; session?: Session }> {
    const runtime = await this.load(code);
    if (runtime === null) return { ack: { ok: false, errorCode: 'ROOM_NOT_FOUND' } };
    const memberId = generateId();
    const token = generateToken();
    return this.enqueue(runtime, async () => {
      const result = logic.requestJoin(runtime.room, {
        memberId,
        nickname,
        tokenHash: hashToken(token),
      });
      if (!result.ok) return { ack: { ok: false, errorCode: result.errorCode } };
      this.bind(runtime, memberId, socketId);
      await this.commit(runtime, result, null);
      return {
        ack: { ok: true, roomCode: runtime.room.code, playerId: memberId, token, role: 'pending' },
        session: { roomId: runtime.room.id, memberId },
      };
    });
  }

  async resume(
    socketId: string,
    code: string,
    token: string,
  ): Promise<{ ack: Ack<{ playerId: string; version: number }>; session?: Session }> {
    const runtime = await this.load(code);
    if (runtime === null) return { ack: { ok: false, errorCode: 'ROOM_NOT_FOUND' } };
    return this.enqueue(runtime, async () => {
      const found = runtime.room.members.find((m) => tokenMatches(token, m.tokenHash));
      if (found === undefined) return { ack: { ok: false, errorCode: 'INVALID_TOKEN' } };
      const wasEmpty = this.connectedIds(runtime).size === 0;
      this.bind(runtime, found.id, socketId);
      if (wasEmpty) {
        // A paused room restarts everyone's grace period instead of acting for them at once.
        const now = this.now();
        for (const memberId of runtime.disconnectedAt.keys()) {
          runtime.disconnectedAt.set(memberId, now);
        }
        const pausedMs = Math.max(0, now - (runtime.pausedAt ?? now));
        runtime.pausedAt = null;
        await this.deps.store.setEmptySince(runtime.room.id, null);
        const game = runtime.room.game;
        const hasRunningTimer =
          game !== null &&
          roomStatus(runtime.room) === 'playing' &&
          awaitedActions(game).some(({ kind }) => timerFor(kind, game.settings.timers) !== null);
        if (hasRunningTimer && pausedMs > 0) {
          const resumed = logic.resumeAfterPause(runtime.room, pausedMs);
          if (!resumed.ok) return { ack: { ok: false, errorCode: resumed.errorCode } };
          await this.commit(runtime, resumed, null);
          return {
            ack: { ok: true, playerId: found.id, version: runtime.room.version },
            session: { roomId: runtime.room.id, memberId: found.id },
          };
        }
      }
      this.broadcast(runtime, []);
      this.reschedule(runtime);
      return {
        ack: { ok: true, playerId: found.id, version: runtime.room.version },
        session: { roomId: runtime.room.id, memberId: found.id },
      };
    });
  }

  async disconnect(socketId: string, session: Session): Promise<void> {
    const runtime = this.rooms.get(session.roomId);
    if (runtime === undefined || runtime.closed) return;
    await this.enqueue(runtime, async () => {
      const sockets = runtime.sockets.get(session.memberId);
      if (sockets === undefined || !sockets.delete(socketId)) return;
      if (sockets.size > 0) return;
      runtime.sockets.delete(session.memberId);
      runtime.disconnectedAt.set(session.memberId, this.now());
      if (this.connectedIds(runtime).size === 0) {
        const pausedAt = this.now();
        runtime.pausedAt = pausedAt;
        await this.deps.store.setEmptySince(runtime.room.id, new Date(pausedAt));
      }
      this.broadcast(runtime, []);
      this.reschedule(runtime);
    });
  }

  // --------------------------------------------------------------- mutations

  async mutate<E extends MutationEvent>(
    session: Session,
    event: E,
    envelope: MutationEnvelope<E>,
  ): Promise<MutationAck> {
    const runtime = this.rooms.get(session.roomId);
    if (runtime === undefined || runtime.closed) {
      return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    }
    return this.enqueue(runtime, async (): Promise<MutationAck> => {
      const room = runtime.room;
      if (!room.members.some((m) => m.id === session.memberId)) {
        return { ok: false, errorCode: 'NOT_AUTHENTICATED' };
      }
      const receipt = await this.deps.store.findReceipt(room.id, envelope.commandId);
      if (receipt) {
        return receipt.ok
          ? { ok: true, version: receipt.version }
          : { ok: false, errorCode: receipt.errorCode as ErrorCode, version: receipt.version };
      }
      if (envelope.expectedVersion !== room.version) {
        return { ok: false, errorCode: 'STALE_VERSION', version: room.version };
      }
      const result = this.runMutation(runtime, session.memberId, event, envelope.payload);
      if (!result.ok) {
        await this.deps.store.saveReceipt(room.id, envelope.commandId, {
          ok: false,
          version: room.version,
          errorCode: result.errorCode,
        });
        return { ok: false, errorCode: result.errorCode, version: room.version };
      }
      await this.commit(runtime, result, envelope.commandId);
      return { ok: true, version: runtime.room.version };
    });
  }

  private runMutation<E extends MutationEvent>(
    runtime: Runtime,
    actorId: string,
    event: E,
    rawPayload: MutationPayload<E>,
  ): logic.LogicResult {
    const room = runtime.room;
    const now = this.now();
    const actor = room.members.find((m) => m.id === actorId);
    if (actor?.role === 'pending' && event !== 'room:leave') {
      return { ok: false, errorCode: 'NOT_A_PLAYER' };
    }
    const context = { now, connectedIds: this.connectedIds(runtime) };
    const payload = rawPayload as Record<string, unknown>;
    const str = (key: string): string => String(payload[key]);

    switch (event) {
      case 'room:approve':
        return logic.approve(room, actorId, str('playerId'), now);
      case 'room:reject':
        return logic.reject(room, actorId, str('playerId'));
      case 'room:leave':
        return logic.leave(room, actorId, context);
      case 'room:updateSettings':
        return logic.updateSettings(
          room,
          actorId,
          (rawPayload as MutationPayload<'room:updateSettings'>).timers,
        );
      case 'room:transferOwner':
        return logic.transferOwner(room, actorId, str('playerId'), now);
      case 'game:start':
        return logic.startGame(room, actorId, this.seed(), this.deps.catalog, now);
      case 'game:rematch':
        return logic.rematch(room, actorId, this.seed(), this.deps.catalog, now);
      default: {
        const command = toEngineCommand(event, actorId, payload);
        if (command === null) return { ok: false, errorCode: 'INVALID_PAYLOAD' };
        return logic.gameCommand(room, command, now);
      }
    }
  }

  // ------------------------------------------------------------- persistence

  private async commit(
    runtime: Runtime,
    result: Extract<logic.LogicResult, { ok: true }>,
    commandId: string | null,
  ): Promise<void> {
    const previousVersion = runtime.room.version;
    const next: RoomSnapshot = { ...result.room, version: previousVersion + 1 };
    try {
      await this.deps.store.save(
        next,
        previousVersion,
        result.events.map((event) => ({ type: event.type, payload: event })),
        commandId === null ? null : { commandId, result: { ok: true, version: next.version } },
      );
    } catch (error) {
      if (error instanceof VersionConflictError) await this.reload(runtime);
      throw error;
    }
    runtime.room = next;

    for (const memberId of result.removedMemberIds) {
      for (const socketId of runtime.sockets.get(memberId) ?? []) {
        this.deps.channel.detach(socketId, result.removedReason);
      }
      runtime.sockets.delete(memberId);
      runtime.disconnectedAt.delete(memberId);
    }
    if (result.deleteRoom) {
      await this.closeRoom(runtime, 'removed');
      return;
    }
    this.broadcast(runtime, result.events);
    this.reschedule(runtime);
  }

  private async reload(runtime: Runtime): Promise<void> {
    const fresh = await this.deps.store.findByCode(runtime.room.code);
    if (fresh) runtime.room = fresh;
  }

  private async closeRoom(runtime: Runtime, reason: 'removed' | 'expired'): Promise<void> {
    runtime.closed = true;
    if (runtime.timer) clearTimeout(runtime.timer);
    for (const sockets of runtime.sockets.values()) {
      for (const socketId of sockets) this.deps.channel.detach(socketId, reason);
    }
    runtime.sockets.clear();
    this.rooms.delete(runtime.room.id);
    this.codeToId.delete(runtime.room.code);
    await this.deps.store.deleteRoom(runtime.room.id);
  }

  // ------------------------------------------------------------- broadcasting

  private connectedIds(runtime: Runtime): Set<string> {
    return new Set([...runtime.sockets.entries()].filter(([, s]) => s.size > 0).map(([id]) => id));
  }

  private sendFullState(runtime: Runtime, memberId: string, socketId: string): void {
    const room = runtime.room;
    const connected = this.connectedIds(runtime);
    const channel = this.deps.channel;
    channel.emit(socketId, 'room:state', roomView(room, memberId, connected));
    const member = room.members.find((m) => m.id === memberId);
    if (room.game === null || member?.role !== 'player') return;
    channel.emit(socketId, 'game:publicState', publicGameMessage(room.game, connected));
    if (room.game.players[memberId]) {
      channel.emit(socketId, 'game:privateState', toPrivateView(room.game, memberId));
    }
  }

  /** Sends every connection its own view; hands only ever go to their owner. */
  private broadcast(runtime: Runtime, events: GameEvent[]): void {
    const room = runtime.room;
    const connected = this.connectedIds(runtime);
    const channel = this.deps.channel;
    const publicMessage = room.game ? publicGameMessage(room.game, connected) : null;
    for (const member of room.members) {
      const sockets = runtime.sockets.get(member.id);
      if (sockets === undefined || sockets.size === 0) continue;
      const view = roomView(room, member.id, connected);
      const isPlayer = member.role === 'player';
      const privateView =
        isPlayer && room.game?.players[member.id] ? toPrivateView(room.game, member.id) : null;
      for (const socketId of sockets) {
        channel.emit(socketId, 'room:state', view);
        if (!isPlayer || publicMessage === null) continue;
        channel.emit(socketId, 'game:publicState', publicMessage);
        if (privateView) channel.emit(socketId, 'game:privateState', privateView);
        if (events.length > 0 && member.id === room.ownerId) {
          channel.emit(socketId, 'game:event', { version: room.version, events });
        }
      }
    }
  }

  // --------------------------------------------------------------- scheduling

  private plan(
    runtime: Runtime,
    now: number,
  ): { due: ScheduledAction | null; nextAt: number | null } {
    const connected = this.connectedIds(runtime);
    if (connected.size === 0 || runtime.closed) return { due: null, nextAt: null };
    const room = runtime.room;
    const grace = this.deps.config.disconnectGraceMs;
    const actions: ScheduledAction[] = [];

    const ownerAwayAt = runtime.disconnectedAt.get(room.ownerId);
    if (
      ownerAwayAt !== undefined &&
      logic.pickNewOwner(room, connected, room.ownerId, false) !== null
    ) {
      actions.push({ kind: 'transferOwner', at: ownerAwayAt + grace });
    }

    const game = room.game;
    if (game && roomStatus(room) === 'playing') {
      for (const { playerId, kind } of awaitedActions(game)) {
        if (autoActionFor(game, playerId) === null) continue;
        const timer = timerFor(kind, game.settings.timers);
        const timerAt = timer === null ? Infinity : game.awaitStartedAt + timer;
        const awayAt = runtime.disconnectedAt.get(playerId);
        const awayDue =
          awayAt === undefined ? Infinity : Math.max(awayAt + grace, game.awaitStartedAt);
        const at = Math.min(timerAt, awayDue);
        if (at !== Infinity) actions.push({ kind: 'autoAct', playerId, at });
      }
    }

    actions.sort((a, b) => a.at - b.at);
    const due = actions.find((action) => action.at <= now) ?? null;
    const later = actions.find((action) => action.at > now);
    return { due, nextAt: later?.at ?? null };
  }

  private reschedule(runtime: Runtime): void {
    if (runtime.timer) clearTimeout(runtime.timer);
    runtime.timer = null;
    const now = this.now();
    const { due, nextAt } = this.plan(runtime, now);
    const at = due ? now : nextAt;
    if (at === null) return;
    runtime.timer = setTimeout(
      () => {
        void this.tick(runtime);
      },
      Math.max(0, at - now) + 5,
    );
  }

  private async tick(runtime: Runtime): Promise<void> {
    if (runtime.closed) return;
    try {
      await this.enqueue(runtime, async () => {
        for (let i = 0; i < MAX_SYSTEM_ACTIONS_PER_TICK; i++) {
          const now = this.now();
          const { due } = this.plan(runtime, now);
          if (due === null) break;
          const result =
            due.kind === 'autoAct'
              ? logic.autoAct(runtime.room, due.playerId, now)
              : logic.autoTransferOwner(runtime.room, {
                  now,
                  connectedIds: this.connectedIds(runtime),
                });
          if (!result.ok) break;
          await this.commit(runtime, result, null);
          if (runtime.closed) return;
        }
        this.reschedule(runtime);
      });
    } catch (error) {
      console.error('Scheduled room action failed', error instanceof Error ? error.message : error);
      this.reschedule(runtime);
    }
  }

  // ------------------------------------------------------------------ loading

  private register(room: RoomSnapshot, restored: boolean, pausedAt: number | null = null): Runtime {
    const runtime: Runtime = {
      room,
      queue: Promise.resolve(),
      sockets: new Map(),
      disconnectedAt: new Map(),
      pausedAt,
      timer: null,
      closed: false,
    };
    if (restored) {
      const now = this.now();
      for (const member of room.members) runtime.disconnectedAt.set(member.id, now);
    }
    this.rooms.set(room.id, runtime);
    this.codeToId.set(room.code, room.id);
    return runtime;
  }

  private async load(code: string): Promise<Runtime | null> {
    const id = this.codeToId.get(code);
    const cached = id === undefined ? undefined : this.rooms.get(id);
    if (cached && !cached.closed) return cached;
    let pending = this.loading.get(code);
    if (pending === undefined) {
      pending = this.deps.store
        .loadByCode(code)
        .then((loaded) =>
          loaded ? this.register(loaded.room, true, loaded.emptySince ?? this.now()) : null,
        )
        .finally(() => this.loading.delete(code));
      this.loading.set(code, pending);
    }
    return pending;
  }

  private bind(runtime: Runtime, memberId: string, socketId: string): void {
    let sockets = runtime.sockets.get(memberId);
    if (sockets === undefined) {
      sockets = new Set();
      runtime.sockets.set(memberId, sockets);
    }
    sockets.add(socketId);
    runtime.disconnectedAt.delete(memberId);
  }

  private enqueue<T>(runtime: Runtime, task: () => Promise<T>): Promise<T> {
    const run = runtime.queue.then(task);
    runtime.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  // ---------------------------------------------------------------- lifecycle

  /** After a restart nobody is connected, so every stored room starts its TTL now. */
  async markAllEmpty(): Promise<void> {
    await this.deps.store.markAllEmpty(new Date(this.now()));
  }

  async sweep(): Promise<number> {
    const cutoff = new Date(this.now() - this.deps.config.roomTtlMs);
    const deleted = await this.deps.store.deleteEmptySince(cutoff);
    for (const id of deleted) {
      const runtime = this.rooms.get(id);
      if (runtime) {
        runtime.closed = true;
        if (runtime.timer) clearTimeout(runtime.timer);
        this.rooms.delete(id);
        this.codeToId.delete(runtime.room.code);
      }
    }
    return deleted.length;
  }

  async shutdown(): Promise<void> {
    await this.deps.store.markAllEmpty(new Date(this.now()));
    for (const runtime of this.rooms.values()) {
      if (runtime.timer) clearTimeout(runtime.timer);
      runtime.closed = true;
      await runtime.queue;
    }
    this.rooms.clear();
    this.codeToId.clear();
  }

  /** Test hook: the stored snapshot for a room code. */
  snapshot(code: string): RoomSnapshot | undefined {
    const id = this.codeToId.get(code);
    return id === undefined ? undefined : this.rooms.get(id)?.room;
  }
}

function defined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

const SIMPLE_COMMANDS: Partial<Record<MutationEvent, GameCommand['type']>> = {
  'game:passSpecial': 'passSpecial',
  'game:draw': 'drawCard',
  'game:lockComment': 'lockComment',
  'game:passComment': 'passComment',
  'game:passNote': 'passNote',
  'game:callLast': 'callLast',
  'game:skipWinner': 'skipWinner',
  'game:nextRound': 'nextRound',
};

/** Maps a validated socket payload to an engine command acting as the session's player. */
export function toEngineCommand(
  event: MutationEvent,
  actorId: string,
  payload: Record<string, unknown>,
): GameCommand | null {
  const simple = SIMPLE_COMMANDS[event];
  if (simple !== undefined) return { type: simple, actorId } as GameCommand;
  const body = defined(payload);
  switch (event) {
    case 'game:exchange':
      return { type: 'exchangeSpecial', actorId, instanceId: String(body.instanceId) };
    case 'game:playSpecial':
      return { ...body, type: 'playSpecial', actorId } as GameCommand;
    case 'game:attackRespond':
      return { ...body, type: 'respondAttack', actorId } as GameCommand;
    case 'game:selectComment':
      return { ...body, type: 'selectComment', actorId } as GameCommand;
    case 'game:reselectComment':
      return { type: 'reselectComment', actorId, instanceId: String(body.instanceId) };
    case 'game:pinDiscard':
      return { type: 'pinDiscard', actorId, instanceId: String(body.instanceId) };
    case 'game:reportLast':
      return { type: 'reportLast', actorId, targetId: String(body.targetId) };
    case 'game:chooseWinner':
      return { type: 'chooseWinner', actorId, winnerId: String(body.winnerId) };
    default:
      return null;
  }
}
