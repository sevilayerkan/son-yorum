import { randomUUID } from 'node:crypto';
import type { GameEvent, PrivateGameView } from '@son-yorum/engine';
import type {
  Ack,
  ClientToServerEvents,
  MutationEvent,
  MutationPayload,
  PublicGameMessage,
  RoomView,
  ServerToClientEvents,
  SessionInfo,
} from '@son-yorum/shared';
import pg from 'pg';
import { io as connect, type Socket } from 'socket.io-client';
import { inject } from 'vitest';
import { loadConfig, type ServerConfig } from '../src/config.js';
import { createPool } from '../src/persistence/db.js';
import { startServer, type RunningServer } from '../src/server.js';

export interface TestServer {
  server: RunningServer;
  url: string;
  pool: pg.Pool;
  clock: { offset: number };
}

export async function startTestServer(
  overrides: Partial<ServerConfig> = {},
  shared?: {
    pool: pg.Pool;
    clock: { offset: number };
    paceBot?: (
      speed: 'fast' | 'normal' | 'slow',
      deadlineMs: number | null,
      seed: number,
    ) => number;
  },
): Promise<TestServer> {
  const pool = shared?.pool ?? createPool(inject('databaseUrl'), { max: 5 });
  const clock = shared?.clock ?? { offset: 0 };
  const config: ServerConfig = {
    ...loadConfig({}),
    port: 0,
    databaseUrl: inject('databaseUrl'),
    disconnectGraceMs: 300,
    entryRequestsPerMinute: 10_000,
    ...overrides,
  };
  const server = await startServer({
    config,
    pool,
    now: () => Date.now() + clock.offset,
    ...(shared?.paceBot ? { paceBot: shared.paceBot } : {}),
  });
  return { server, url: `http://127.0.0.1:${String(server.port)}`, pool, clock };
}

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export class TestClient {
  room: RoomView | null = null;
  publicState: PublicGameMessage | null = null;
  privateState: PrivateGameView | null = null;
  events: GameEvent[] = [];
  closedReason: string | null = null;
  /** Every raw message received, to check that nothing private leaks. */
  readonly received: unknown[] = [];
  session: SessionInfo | null = null;

  private constructor(readonly socket: ClientSocket) {
    socket.onAny((_event: string, ...args: unknown[]) => {
      this.received.push(...args);
    });
    socket.on('room:state', (view) => {
      this.room = view;
    });
    socket.on('game:publicState', (view) => {
      this.publicState = view;
    });
    socket.on('game:privateState', (view) => {
      this.privateState = view;
    });
    socket.on('game:event', (message) => {
      this.events.push(...message.events);
    });
    socket.on('room:closed', (reason) => {
      this.closedReason = reason;
    });
  }

  static async connect(url: string): Promise<TestClient> {
    const socket: ClientSocket = connect(url, { transports: ['websocket'], forceNew: true });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => {
        resolve();
      });
      socket.once('connect_error', reject);
    });
    return new TestClient(socket);
  }

  get id(): string {
    return this.session?.playerId ?? this.room?.selfId ?? '';
  }

  async create(nickname: string): Promise<SessionInfo> {
    const ack = await this.socket.emitWithAck('room:create', { nickname });
    if (!ack.ok) throw new Error(`create failed: ${ack.errorCode}`);
    this.session = ack;
    await this.until(() => this.room !== null);
    return ack;
  }

  async join(code: string, nickname: string): Promise<Ack<SessionInfo>> {
    const ack = await this.socket.emitWithAck('room:join', { code, nickname });
    if (ack.ok) {
      this.session = ack;
      await this.until(() => this.room !== null);
    }
    return ack;
  }

  async resume(code: string, token: string): Promise<Ack<{ playerId: string; version: number }>> {
    return this.socket.emitWithAck('room:resume', { code, token });
  }

  async send<E extends MutationEvent>(
    event: E,
    payload: MutationPayload<E>,
    options: { commandId?: string; expectedVersion?: number } = {},
  ): Promise<Ack<{ version: number }>> {
    const emit = this.socket.emitWithAck.bind(this.socket) as (
      event: string,
      envelope: unknown,
    ) => Promise<Ack<{ version: number }>>;
    return emit(event, {
      commandId: options.commandId ?? randomUUID(),
      expectedVersion: options.expectedVersion ?? this.room?.version ?? 0,
      payload,
    });
  }

  /** Sends a command and fails the test when it is rejected. */
  async must<E extends MutationEvent>(event: E, payload: MutationPayload<E>): Promise<number> {
    const ack = await this.send(event, payload);
    if (!ack.ok) throw new Error(`${event} failed: ${ack.errorCode}`);
    await this.until(() => (this.room?.version ?? 0) >= ack.version);
    return ack.version;
  }

  async until(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
    const started = Date.now();
    while (!predicate()) {
      if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for condition');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  close(): void {
    this.socket.disconnect();
  }
}

/** Creates a room with `count` approved players; the first one is the owner. */
export async function roomWithPlayers(url: string, count: number): Promise<TestClient[]> {
  const owner = await TestClient.connect(url);
  const { roomCode } = await owner.create('Oyuncu1');
  const clients = [owner];
  for (let i = 2; i <= count; i++) {
    const client = await TestClient.connect(url);
    const ack = await client.join(roomCode, `Oyuncu${String(i)}`);
    if (!ack.ok) throw new Error(`join failed: ${ack.errorCode}`);
    await owner.until(() => owner.room?.members.some((m) => m.id === client.id) === true);
    await owner.must('room:approve', { playerId: client.id });
    clients.push(client);
  }
  await Promise.all(
    clients.map((client) =>
      client.until(() => client.room?.members.every((m) => m.role === 'player') === true),
    ),
  );
  return clients;
}

export async function startedGame(url: string, count: number): Promise<TestClient[]> {
  const clients = await roomWithPlayers(url, count);
  const [owner] = clients;
  if (owner === undefined) throw new Error('no owner');
  await owner.must('game:start', {});
  await Promise.all(clients.map((client) => client.until(() => client.privateState !== null)));
  return clients;
}

/** Waits until every client has seen at least `version` of the room. */
export async function sync(clients: TestClient[], version: number): Promise<void> {
  await Promise.all(
    clients.map((client) => client.until(() => (client.room?.version ?? 0) >= version)),
  );
}

export function closeAll(clients: TestClient[]): void {
  for (const client of clients) client.close();
}
