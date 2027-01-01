import {
  autoActionFor,
  awaitedActions,
  toPrivateView,
  type AwaitKind,
  type ContentCatalog,
  type GameCommand,
  type GameEvent,
  type GameState,
} from '@son-yorum/engine';
import {
  chooseBotCommand,
  hashSeed,
  mulberry32,
  nextBotId,
  observeBot,
  pacedDelay,
  botNicknames,
  BOT_NICKNAMES,
  ENGLISH_BOT_NICKNAMES,
  armBotSlot,
  cancelBotSlot,
  botActionIsCurrent,
  type BotContent,
  type BotSlot,
} from '@son-yorum/bots';
import type { BotSpeed, DeckLanguage } from '@son-yorum/shared';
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
import type { OperationalMetrics, PresenceGauges } from '../analytics/operational.js';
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
import { connectedActiveCount, publicGameMessage, roomView } from './projection.js';
import { UnsupportedSnapshotError, playableSnapshot } from './snapshotGate.js';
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
  detach(socketId: string, reason: 'rejected' | 'removed' | 'expired' | 'replaced'): void;
}

export interface ManagerDeps {
  store: RoomStore;
  channel: ClientChannel;
  config: ServerConfig;
  catalogs: Readonly<Record<DeckLanguage, ContentCatalog>>;
  metrics: OperationalMetrics;
  now?: () => number;
  seed?: () => number;
  /** Overrides bot pacing. Production uses the speed bands. */
  paceBot?: (speed: BotSpeed, deadlineMs: number | null, seed: number) => number;
}

interface Runtime {
  room: RoomSnapshot;
  queue: Promise<void>;
  sockets: Map<string, Set<string>>;
  disconnectedAt: Map<string, number>;
  /** When the last connection left; persisted through rooms.empty_since. */
  pausedAt: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  botToken: number;
  /** Bots that declined or failed at this version are not asked again until the state changes. */
  botSkip: { version: number; ids: string[] } | null;
  closed: boolean;
}

type ScheduledAction =
  | { kind: 'autoAct'; playerId: string; at: number; awaitKind: AwaitKind }
  | { kind: 'lapse'; playerId: string; at: number }
  | { kind: 'transferOwner'; at: number };

const MAX_SYSTEM_ACTIONS_PER_TICK = 64;

export class RoomManager {
  private readonly rooms = new Map<string, Runtime>();
  private readonly codeToId = new Map<string, string>();
  private readonly loading = new Map<string, Promise<Runtime | null>>();
  private readonly now: () => number;
  private readonly seed: () => number;
  private readonly content: Readonly<Record<DeckLanguage, BotContent>>;
  private readonly paceBot: (speed: BotSpeed, deadlineMs: number | null, seed: number) => number;

  constructor(private readonly deps: ManagerDeps) {
    this.now = deps.now ?? Date.now;
    this.seed = deps.seed ?? generateSeed;
    this.content = { tr: contentIndex(deps.catalogs.tr), en: contentIndex(deps.catalogs.en) };
    this.paceBot =
      deps.paceBot ??
      ((speed, deadlineMs, seed) => pacedDelay(speed, mulberry32(seed), deadlineMs));
  }

  // ---------------------------------------------------------------- sessions

  async create(
    socketId: string,
    nickname: string,
    deckLanguage?: DeckLanguage,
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
        deckLanguage,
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

  async createSolo(
    socketId: string,
    input: {
      nickname: string;
      botCount: number;
      difficulty: logic.SoloBotInput['difficulty'];
      speed: logic.SoloBotInput['speed'];
      timers: RoomSnapshot['settings']['timers'];
      startingComments?: number | undefined;
      deckLanguage?: DeckLanguage | undefined;
      capsOnly?: boolean | undefined;
    },
  ): Promise<{ ack: Ack<SessionInfo>; session?: Session }> {
    const ownerId = generateId();
    const token = generateToken();
    const names = botNicknames(
      input.nickname,
      input.botCount,
      mulberry32(this.seed()),
      input.deckLanguage === 'en' ? ENGLISH_BOT_NICKNAMES : BOT_NICKNAMES,
    );
    const bots = names.map((nickname) => ({
      id: generateId(),
      nickname,
      tokenHash: hashToken(generateToken()),
      difficulty: input.difficulty,
      speed: input.speed,
    }));
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const lobby = logic.createSoloRoom({
        id: generateId(),
        code: generateRoomCode(),
        ownerId,
        nickname: input.nickname,
        tokenHash: hashToken(token),
        now: this.now(),
        timers: input.timers,
        startingComments: input.startingComments,
        deckLanguage: input.deckLanguage,
        capsOnly: input.capsOnly,
        bots,
      });
      if (!(await this.deps.store.insert(lobby))) continue;
      const runtime = this.register(lobby, false);
      this.bind(runtime, ownerId, socketId);
      const started = logic.startGame(
        lobby,
        ownerId,
        this.seed(),
        this.deps.catalogs[deckLanguageOf(lobby)],
        this.now(),
      );
      if (!started.ok) {
        await this.closeRoom(runtime, 'removed');
        return { ack: { ok: false, errorCode: started.errorCode } };
      }
      await this.commit(runtime, started, null);
      return {
        ack: { ok: true, roomCode: runtime.room.code, playerId: ownerId, token, role: 'player' },
        session: { roomId: runtime.room.id, memberId: ownerId },
      };
    }
    return { ack: { ok: false, errorCode: 'INTERNAL_ERROR' } };
  }

  async join(
    socketId: string,
    code: string,
    nickname: string,
  ): Promise<{ ack: Ack<SessionInfo>; session?: Session }> {
    const loaded = await this.loadOrReject(code);
    if (!loaded.ok) return { ack: { ok: false, errorCode: loaded.errorCode } };
    const runtime = loaded.runtime;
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
    const loaded = await this.loadOrReject(code);
    if (!loaded.ok) return { ack: { ok: false, errorCode: loaded.errorCode } };
    const runtime = loaded.runtime;
    return this.enqueue(runtime, async () => {
      const found = runtime.room.members.find((m) => tokenMatches(token, m.tokenHash));
      if (found === undefined || found.bot !== undefined) {
        return { ack: { ok: false, errorCode: 'INVALID_TOKEN' } };
      }
      const connectedBefore = this.connectedIds(runtime);
      const wasPaused = this.gamePaused(runtime, connectedBefore);
      const wasAway = runtime.disconnectedAt.has(found.id);
      const wasEmpty = connectedBefore.size === 0;
      this.bind(runtime, found.id, socketId);
      const arrived = await this.finishArrival(runtime, found.id, wasPaused, wasAway, wasEmpty);
      if (arrived !== null) return { ack: { ok: false, errorCode: arrived } };
      this.broadcast(runtime, []);
      await this.emitHostHistory(runtime, found.id, socketId);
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
      const connected = this.connectedIds(runtime);
      if (connected.size === 0) {
        runtime.pausedAt ??= this.now();
        await this.deps.store.setEmptySince(runtime.room.id, new Date(runtime.pausedAt));
      } else if (this.gamePaused(runtime, connected)) {
        runtime.pausedAt ??= this.now();
      }
      // A disconnected non-voter stops blocking the vote at once.
      if (await this.syncVoting(runtime)) return;
      this.broadcast(runtime, []);
      this.reschedule(runtime);
    });
  }

  /** Commits a vote that the current connections complete. True when it committed. */
  private async syncVoting(runtime: Runtime): Promise<boolean> {
    const synced = logic.syncVote(runtime.room, this.now(), this.connectedIds(runtime));
    if (!synced.ok) return false;
    await this.commit(runtime, synced, null);
    return true;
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
        this.deps.metrics.recordCommand(false);
        return { ok: false, errorCode: 'STALE_VERSION', version: room.version };
      }
      const wasPaused = this.gamePaused(runtime, this.connectedIds(runtime));
      const result = this.runMutation(runtime, session.memberId, event, envelope.payload);
      if (!result.ok) {
        await this.deps.store.saveReceipt(room.id, envelope.commandId, {
          ok: false,
          version: room.version,
          errorCode: result.errorCode,
        });
        this.deps.metrics.recordCommand(false);
        return { ok: false, errorCode: result.errorCode, version: room.version };
      }
      await this.commit(runtime, result, envelope.commandId);
      if (event === 'room:pause' && !runtime.closed) await this.afterHostPause(runtime, wasPaused);
      this.deps.metrics.recordCommand(true);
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
      case 'room:updateSettings': {
        const settings = rawPayload as MutationPayload<'room:updateSettings'>;
        return logic.updateSettings(room, actorId, settings.timers, settings);
      }
      case 'room:transferOwner':
        return logic.transferOwner(room, actorId, str('playerId'), now);
      case 'room:pause': {
        const { paused } = rawPayload as MutationPayload<'room:pause'>;
        const frozenSince = runtime.pausedAt;
        const resumedAfterMs =
          paused || frozenSince === null || this.connectionPaused(runtime, context.connectedIds)
            ? 0
            : Math.max(0, now - frozenSince);
        return logic.setHostPause(room, actorId, paused, resumedAfterMs, now);
      }
      case 'game:start':
        return logic.startGame(
          room,
          actorId,
          this.seed(),
          this.deps.catalogs[deckLanguageOf(room)],
          now,
          context.connectedIds,
        );
      case 'game:rematch':
        return logic.rematch(
          room,
          actorId,
          this.seed(),
          this.deps.catalogs[deckLanguageOf(room)],
          now,
          context.connectedIds,
        );
      default: {
        const command = toEngineCommand(event, actorId, payload);
        if (command === null) return { ok: false, errorCode: 'INVALID_PAYLOAD' };
        return logic.gameCommand(room, command, now, this.connectedIds(runtime));
      }
    }
  }

  // ------------------------------------------------------------- persistence

  private async commit(
    runtime: Runtime,
    result: Extract<logic.LogicResult, { ok: true }>,
    commandId: string | null,
  ): Promise<void> {
    const before = runtime.room;
    const next: RoomSnapshot = { ...result.room, version: before.version + 1 };
    try {
      await this.deps.store.save(
        before,
        next,
        before.version,
        result.events.map((event) => ({ type: event.type, payload: event })),
        commandId === null ? null : { commandId, result: { ok: true, version: next.version } },
        new Date(this.now()),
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
    if (fresh === null) return;
    try {
      runtime.room = playableSnapshot(fresh);
    } catch (error) {
      if (error instanceof UnsupportedSnapshotError) {
        console.error('Refusing to reload incompatible snapshot', runtime.room.code, error.reason);
        return;
      }
      throw error;
    }
  }

  private async closeRoom(runtime: Runtime, reason: 'removed' | 'expired'): Promise<void> {
    runtime.closed = true;
    if (runtime.timer) clearTimeout(runtime.timer);
    runtime.timer = null;
    this.clearBotTimer(runtime);
    for (const sockets of runtime.sockets.values()) {
      for (const socketId of sockets) this.deps.channel.detach(socketId, reason);
    }
    runtime.sockets.clear();
    this.rooms.delete(runtime.room.id);
    this.codeToId.delete(runtime.room.code);
    await this.deps.store.deleteRoom(runtime.room, new Date(this.now()));
  }

  // ------------------------------------------------------------- broadcasting

  private connectedIds(runtime: Runtime): Set<string> {
    const ids = new Set(
      [...runtime.sockets.entries()].filter(([, sockets]) => sockets.size > 0).map(([id]) => id),
    );
    const owner = runtime.room.members.find((member) => member.id === runtime.room.ownerId);
    const humanOnline =
      runtime.room.mode === 'single' &&
      owner !== undefined &&
      (runtime.sockets.get(runtime.room.ownerId)?.size ?? 0) > 0;
    if (humanOnline) {
      for (const member of runtime.room.members) {
        if (member.bot === undefined) continue;
        ids.add(member.id);
        runtime.disconnectedAt.delete(member.id);
      }
    }
    return ids;
  }

  private botIds(runtime: Runtime): Set<string> {
    return new Set(
      runtime.room.members.filter((member) => member.bot !== undefined).map((member) => member.id),
    );
  }

  private sendFullState(runtime: Runtime, memberId: string, socketId: string): void {
    const room = runtime.room;
    const connected = this.connectedIds(runtime);
    const channel = this.deps.channel;
    channel.emit(socketId, 'room:state', roomView(room, memberId, connected));
    const member = room.members.find((m) => m.id === memberId);
    if (room.game === null || member?.role !== 'player') return;
    channel.emit(
      socketId,
      'game:publicState',
      publicGameMessage(room.game, connected, this.botIds(runtime)),
    );
    if (room.game.players[memberId]) {
      channel.emit(socketId, 'game:privateState', toPrivateView(room.game, memberId, connected));
    }
  }

  /** Stored activity returns only to the current host, without keyboard drafts. */
  private async emitHostHistory(
    runtime: Runtime,
    memberId: string,
    socketId: string,
  ): Promise<void> {
    if (memberId !== runtime.room.ownerId || runtime.room.game === null) return;
    const events = await this.deps.store.recentEvents(runtime.room.id, 80);
    if (events.length === 0) return;
    this.deps.channel.emit(socketId, 'game:event', {
      version: runtime.room.version,
      events,
      replace: true,
    });
  }

  /** Sends every connection its own view; hands only ever go to their owner. */
  private broadcast(runtime: Runtime, events: GameEvent[]): void {
    const room = runtime.room;
    const connected = this.connectedIds(runtime);
    const channel = this.deps.channel;
    const publicMessage = room.game
      ? publicGameMessage(room.game, connected, this.botIds(runtime))
      : null;
    for (const member of room.members) {
      const sockets = runtime.sockets.get(member.id);
      if (sockets === undefined || sockets.size === 0) continue;
      const view = roomView(room, member.id, connected);
      const isPlayer = member.role === 'player';
      const privateView =
        isPlayer && room.game?.players[member.id]
          ? toPrivateView(room.game, member.id, connected)
          : null;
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
    if (runtime.closed) return { due: null, nextAt: null };
    const room = runtime.room;
    const grace = this.deps.config.disconnectGraceMs;
    const actions: ScheduledAction[] = [];
    const paused = this.gamePaused(runtime, connected);

    const ownerAwayAt = runtime.disconnectedAt.get(room.ownerId);
    if (
      ownerAwayAt !== undefined &&
      logic.pickNewOwner(room, connected, room.ownerId, false) !== null
    ) {
      actions.push({ kind: 'transferOwner', at: ownerAwayAt + grace });
    }

    const game = room.game;
    if (game && roomStatus(room) === 'playing' && !paused) {
      for (const action of awaitedActions(game)) {
        const awayAt = runtime.disconnectedAt.get(action.playerId);
        const disconnected = awayAt !== undefined;
        if (disconnected && (action.kind === 'turn' || action.kind === 'drawDecision')) continue;
        if (action.durationMs === null || autoActionFor(game, action) === null) continue;
        actions.push({
          kind: 'autoAct',
          playerId: action.playerId,
          awaitKind: action.kind,
          at: action.startedAt + action.durationMs,
        });
      }
      for (const playerId of game.seatOrder) {
        if (game.players[playerId]?.status !== 'active') continue;
        if (game.lapsedIds.includes(playerId)) continue;
        if (room.members.find((member) => member.id === playerId)?.bot !== undefined) continue;
        const awayAt = runtime.disconnectedAt.get(playerId);
        if (awayAt === undefined) continue;
        actions.push({ kind: 'lapse', playerId, at: awayAt + grace });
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
    this.planBot(runtime);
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

  private clearBotTimer(runtime: Runtime): void {
    cancelBotSlot(this.botSlot(runtime));
  }

  private planBot(runtime: Runtime): void {
    this.clearBotTimer(runtime);
    if (runtime.closed || runtime.room.mode !== 'single') return;
    if (roomStatus(runtime.room) !== 'playing' || runtime.room.game === null) return;
    const connected = this.connectedIds(runtime);
    if (!connected.has(runtime.room.ownerId) || this.gamePaused(runtime, connected)) return;
    const game = runtime.room.game;
    const skipped =
      runtime.botSkip !== null && runtime.botSkip.version === runtime.room.version
        ? new Set(runtime.botSkip.ids)
        : new Set<string>();
    let actorId: string | null = null;
    let member: RoomSnapshot['members'][number] | undefined;
    let command: GameCommand | null = null;
    for (let guard = 0; guard < 16 && command === null; guard += 1) {
      actorId = nextBotId(game, this.botIds(runtime), skipped);
      if (actorId === null) return;
      member = runtime.room.members.find((item) => item.id === actorId);
      if (member?.bot === undefined) return;
      const observation = observeBot(
        game,
        actorId,
        this.content[deckLanguageOf(runtime.room)],
        connected,
      );
      const seed = hashSeed(`${runtime.room.id}:${String(runtime.room.version)}:${actorId}`);
      const chosen = chooseBotCommand(observation, member.bot.difficulty, mulberry32(seed));
      if (chosen === null || chosen.actorId !== actorId) {
        skipped.add(actorId);
        runtime.botSkip = { version: runtime.room.version, ids: [...skipped] };
        command = null;
        continue;
      }
      command = chosen;
    }
    if (actorId === null || member?.bot === undefined || command === null) return;
    const deadline = botDeadlineMs(game, command, this.now());
    const seed = hashSeed(`${runtime.room.id}:${String(runtime.room.version)}:${actorId}`);
    const delay = this.paceBot(member.bot.speed, deadline, seed);
    const ticketVersion = runtime.room.version;
    const dueId = actorId;
    armBotSlot(this.botSlot(runtime), delay, (token) => {
      void this.runBot(runtime, token, ticketVersion, dueId);
    });
  }

  private botSlot(runtime: Runtime): BotSlot {
    return {
      get token() {
        return runtime.botToken;
      },
      set token(value: number) {
        runtime.botToken = value;
      },
      get timer() {
        return runtime.botTimer;
      },
      set timer(value: ReturnType<typeof setTimeout> | null) {
        runtime.botTimer = value;
      },
    };
  }

  private async runBot(
    runtime: Runtime,
    token: number,
    ticketVersion: number,
    ticketActorId: string,
  ): Promise<void> {
    if (runtime.closed || runtime.botToken !== token) return;
    await this.enqueue(runtime, async () => {
      if (runtime.closed || runtime.botToken !== token) return;
      runtime.botTimer = null;
      const game = runtime.room.game;
      if (game === null || roomStatus(runtime.room) !== 'playing') return;
      const connected = this.connectedIds(runtime);
      if (!connected.has(runtime.room.ownerId) || this.gamePaused(runtime, connected)) return;
      const skipped =
        runtime.botSkip !== null && runtime.botSkip.version === runtime.room.version
          ? new Set(runtime.botSkip.ids)
          : new Set<string>();
      const actorId = nextBotId(game, this.botIds(runtime), skipped);
      if (
        actorId === null ||
        !botActionIsCurrent(ticketVersion, runtime.room.version, ticketActorId, actorId)
      ) {
        this.planBot(runtime);
        return;
      }
      const member = runtime.room.members.find((item) => item.id === actorId);
      if (member?.bot === undefined) return;
      const version = runtime.room.version;
      const observation = observeBot(
        game,
        actorId,
        this.content[deckLanguageOf(runtime.room)],
        connected,
      );
      const seed = hashSeed(`${runtime.room.id}:${String(version)}:${actorId}`);
      const command = chooseBotCommand(observation, member.bot.difficulty, mulberry32(seed));
      if (command === null || command.actorId !== actorId) {
        runtime.botSkip = { version, ids: [...skipped, actorId] };
        this.planBot(runtime);
        return;
      }
      if (runtime.room.version !== version) return;
      const result = logic.gameCommand(runtime.room, command, this.now(), connected);
      if (!result.ok) {
        runtime.botSkip = { version, ids: [...skipped, actorId] };
        this.planBot(runtime);
        return;
      }
      await this.commit(runtime, result, null);
    });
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
            due.kind === 'transferOwner'
              ? logic.autoTransferOwner(runtime.room, {
                  now,
                  connectedIds: this.connectedIds(runtime),
                })
              : due.kind === 'lapse'
                ? logic.connectionLapsed(
                    runtime.room,
                    due.playerId,
                    now,
                    this.connectedIds(runtime),
                  )
                : logic.autoAct(
                    runtime.room,
                    due.playerId,
                    due.awaitKind,
                    now,
                    this.connectedIds(runtime),
                  );
          if (!result.ok) {
            if (result.errorCode === 'NOTHING_TO_DO') continue;
            break;
          }
          await this.commit(runtime, result, null);
          if (runtime.closed) return;
        }
        this.reschedule(runtime);
      });
    } catch (error) {
      console.error('Scheduled room action failed', error instanceof Error ? error.message : error);
      this.deps.metrics.recordInternalError();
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
      botTimer: null,
      botToken: 0,
      botSkip: null,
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

  private async loadOrReject(
    code: string,
  ): Promise<
    | { ok: true; runtime: Runtime }
    | { ok: false; errorCode: 'ROOM_NOT_FOUND' | 'UNSUPPORTED_SNAPSHOT' }
  > {
    try {
      const runtime = await this.load(code);
      if (runtime === null) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
      return { ok: true, runtime };
    } catch (error) {
      if (error instanceof UnsupportedSnapshotError) {
        return { ok: false, errorCode: 'UNSUPPORTED_SNAPSHOT' };
      }
      throw error;
    }
  }

  private async load(code: string): Promise<Runtime | null> {
    const id = this.codeToId.get(code);
    const cached = id === undefined ? undefined : this.rooms.get(id);
    if (cached && !cached.closed) return cached;
    let pending = this.loading.get(code);
    if (pending === undefined) {
      pending = this.deps.store
        .loadByCode(code)
        .then((loaded) => {
          if (!loaded) return null;
          try {
            const room = playableSnapshot(loaded.room);
            // A host pause that began before the room emptied keeps its own start.
            const emptySince = loaded.emptySince ?? this.now();
            const pausedAt =
              room.hostPausedAt === undefined
                ? emptySince
                : Math.min(room.hostPausedAt, emptySince);
            return this.register(room, true, pausedAt);
          } catch (error) {
            if (error instanceof UnsupportedSnapshotError) {
              console.error('Rejected room snapshot', code, error.reason);
            }
            throw error;
          }
        })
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
    for (const old of [...sockets]) {
      if (old === socketId) continue;
      sockets.delete(old);
      this.deps.channel.detach(old, 'replaced');
    }
    sockets.add(socketId);
    runtime.disconnectedAt.delete(memberId);
  }

  private gamePaused(runtime: Runtime, connected: ReadonlySet<string>): boolean {
    const game = runtime.room.game;
    if (game === null || roomStatus(runtime.room) !== 'playing') return false;
    return runtime.room.hostPausedAt !== undefined || connectedActiveCount(game, connected) < 2;
  }

  /** Fewer than two connected competitors, whatever the host chose. */
  private connectionPaused(runtime: Runtime, connected: ReadonlySet<string>): boolean {
    const game = runtime.room.game;
    if (game === null || roomStatus(runtime.room) !== 'playing') return false;
    return connectedActiveCount(game, connected) < 2;
  }

  /**
   * Keeps the shared pause clock in step after the host stops or resumes the game.
   * The game clocks already moved inside the committed snapshot; here the grace timers follow.
   */
  private async afterHostPause(runtime: Runtime, wasPaused: boolean): Promise<void> {
    const now = this.now();
    const nowPaused = this.gamePaused(runtime, this.connectedIds(runtime));
    if (nowPaused) {
      runtime.pausedAt ??= now;
    } else if (wasPaused && runtime.pausedAt !== null) {
      const pausedMs = Math.max(0, now - runtime.pausedAt);
      for (const [id, at] of runtime.disconnectedAt) runtime.disconnectedAt.set(id, at + pausedMs);
      runtime.pausedAt = null;
      // A vote may have completed while play was stopped.
      if (await this.syncVoting(runtime)) return;
    }
    this.reschedule(runtime);
  }

  /** Restores frozen clocks when play can continue, and tells the engine the player is back. */
  private async finishArrival(
    runtime: Runtime,
    memberId: string,
    wasPaused: boolean,
    wasAway: boolean,
    wasEmpty: boolean,
  ): Promise<ErrorCode | null> {
    const now = this.now();
    const connected = this.connectedIds(runtime);
    if (wasEmpty) await this.deps.store.setEmptySince(runtime.room.id, null);
    const nowPaused = this.gamePaused(runtime, connected);
    if (wasPaused && !nowPaused && runtime.pausedAt !== null) {
      const pausedMs = Math.max(0, now - runtime.pausedAt);
      for (const [id, at] of runtime.disconnectedAt) runtime.disconnectedAt.set(id, at + pausedMs);
      runtime.pausedAt = null;
      if (pausedMs > 0) {
        const resumed = logic.resumeAfterPause(runtime.room, pausedMs);
        if (!resumed.ok) return resumed.errorCode;
        await this.commit(runtime, resumed, null);
      }
    } else if (nowPaused) {
      runtime.pausedAt ??= now;
    }
    if (wasAway) {
      const restored = logic.playerReconnected(runtime.room, memberId, wasPaused, now, connected);
      if (!restored.ok) {
        if (restored.errorCode !== 'NOTHING_TO_DO') return restored.errorCode;
      } else await this.commit(runtime, restored, null);
    }
    // Voting stays blocked while paused; on resume the vote may already be complete.
    await this.syncVoting(runtime);
    return null;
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
    const now = this.now();
    const cutoff = new Date(now - this.deps.config.roomTtlMs);
    const deleted = await this.deps.store.deleteEmptySince(cutoff, new Date(now));
    for (const id of deleted) {
      const runtime = this.rooms.get(id);
      if (runtime) {
        runtime.closed = true;
        if (runtime.timer) clearTimeout(runtime.timer);
        runtime.timer = null;
        this.clearBotTimer(runtime);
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
      runtime.timer = null;
      this.clearBotTimer(runtime);
      runtime.closed = true;
      await runtime.queue;
    }
    this.rooms.clear();
    this.codeToId.clear();
  }

  /** Live presence for the process. Seated humans and sockets are counted separately. */
  presence(): PresenceGauges {
    const gauges: PresenceGauges = {
      connectedHumanPlayers: 0,
      connectedPendingHumans: 0,
      activeRooms: 0,
      pausedRooms: 0,
      waitingLobbies: 0,
      finishedRooms: 0,
    };
    for (const runtime of this.rooms.values()) {
      if (runtime.closed) continue;
      for (const member of runtime.room.members) {
        if (member.bot !== undefined) continue;
        if ((runtime.sockets.get(member.id)?.size ?? 0) === 0) continue;
        if (member.role === 'player') gauges.connectedHumanPlayers += 1;
        else gauges.connectedPendingHumans += 1;
      }
      const status = roomStatus(runtime.room);
      if (status === 'lobby') gauges.waitingLobbies += 1;
      else if (status === 'finished') gauges.finishedRooms += 1;
      else if (this.gamePaused(runtime, this.connectedIds(runtime))) gauges.pausedRooms += 1;
      else gauges.activeRooms += 1;
    }
    return gauges;
  }

  /** Test hook: the stored snapshot for a room code. */
  snapshot(code: string): RoomSnapshot | undefined {
    const id = this.codeToId.get(code);
    return id === undefined ? undefined : this.rooms.get(id)?.room;
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function defined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

const SIMPLE_COMMANDS: Partial<Record<MutationEvent, GameCommand['type']>> = {
  'game:draw': 'drawCard',
  'game:keepDrawn': 'keepDrawn',
  'game:playDrawn': 'playDrawn',
  'game:cancelChoice': 'cancelChoice',
  'game:callLast': 'callLast',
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
    case 'game:playSpecial':
      return { type: 'playSpecial', actorId, instanceId: text(body.instanceId) };
    case 'game:confirmChoice':
      return {
        type: 'confirmChoice',
        actorId,
        ...(body.targetId === undefined ? {} : { targetId: text(body.targetId) }),
        ...(body.cardIds === undefined ? {} : { cardIds: body.cardIds as string[] }),
      };
    case 'game:playComment':
      return {
        type: 'playComment',
        actorId,
        instanceIds: body.instanceIds as string[],
        ...(body.floodId === undefined ? {} : { floodId: text(body.floodId) }),
        ...(body.pinId === undefined ? {} : { pinId: text(body.pinId) }),
      };
    case 'game:submitKeyboard':
      return {
        type: 'submitKeyboard',
        actorId,
        instanceId: text(body.instanceId),
        text: text(body.text),
      };
    case 'game:saveKeyboard':
      return { type: 'saveKeyboard', actorId, text: text(body.text) };
    case 'game:attackRespond':
      return { ...body, type: 'respondAttack', actorId } as GameCommand;
    case 'game:pinDiscard':
      return { type: 'pinDiscard', actorId, instanceId: text(body.instanceId) };
    case 'game:reportLast':
      return { type: 'reportLast', actorId, targetId: text(body.targetId) };
    case 'game:chooseWinner':
      return { type: 'chooseWinner', actorId, commentInstanceId: text(body.commentInstanceId) };
    case 'game:castVote':
      return { type: 'castVote', actorId, commentInstanceId: text(body.commentInstanceId) };
    default:
      return null;
  }
}

function commandClock(command: GameCommand): AwaitKind | null {
  switch (command.type) {
    case 'callLast':
      return 'sonYorum';
    case 'respondAttack':
      return 'attack';
    case 'confirmChoice':
    case 'cancelChoice':
      return 'choice';
    case 'submitKeyboard':
    case 'saveKeyboard':
      return 'keyboard';
    case 'pinDiscard':
      return 'pin';
    case 'keepDrawn':
    case 'playDrawn':
      return 'drawDecision';
    case 'playComment':
    case 'playSpecial':
    case 'drawCard':
      return 'turn';
    default:
      return null;
  }
}

function botDeadlineMs(game: GameState, command: GameCommand, now: number): number | null {
  const kind = commandClock(command);
  if (kind === null) return null;
  const action = awaitedActions(game).find(
    (item) => item.playerId === command.actorId && item.kind === kind,
  );
  if (action === undefined || action.durationMs === null) return null;
  return action.startedAt + action.durationMs - now;
}

function deckLanguageOf(room: RoomSnapshot): DeckLanguage {
  return room.settings.deckLanguage ?? 'tr';
}

function contentIndex(catalog: ContentCatalog): BotContent {
  const texts = new Map<string, { text: string; tags: readonly string[] }>();
  for (const tweet of catalog.tweets) texts.set(tweet.id, tweet);
  for (const comment of catalog.comments) texts.set(comment.id, comment);
  for (const special of catalog.specials) texts.set(special.id, special);
  return {
    textOf(contentId: string) {
      const found = texts.get(contentId);
      return found === undefined ? null : { text: found.text, tags: found.tags };
    },
    comments: catalog.comments.map((comment) => ({ text: comment.text, tags: comment.tags })),
  };
}
