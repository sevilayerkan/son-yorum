import type { Server as HttpServer } from 'node:http';
import {
  MUTATION_EVENTS,
  createRoomSchema,
  createSoloSchema,
  envelopeSchema,
  joinRoomSchema,
  resumeRoomSchema,
  type Ack,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@son-yorum/shared';
import { Server, type Socket } from 'socket.io';
import { isUnexpectedDisconnect, type OperationalMetrics } from '../analytics/operational.js';
import type { ClientChannel, RoomManager, Session } from '../rooms/manager.js';
import { resolveClientIp } from '../security/clientIp.js';
import { KeyedRateLimiter, TokenBucket } from '../security/rateLimit.js';

interface SocketData {
  session: Session | null;
  bucket: TokenBucket;
}

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

export interface SocketOptions {
  corsOrigins: string[];
  entryRequestsPerMinute: number;
  trustedProxies: readonly string[];
  metrics: OperationalMetrics;
  now?: () => number;
}

type AnyAck = (result: Ack) => void;

function respond(ack: unknown, result: Ack): void {
  if (typeof ack === 'function') (ack as AnyAck)(result);
}

export function createSocketServer(
  httpServer: HttpServer,
  options: SocketOptions,
): { io: GameServer; attach: (manager: RoomManager) => void; channel: ClientChannel } {
  const now = options.now ?? Date.now;
  const metrics = options.metrics;
  const io: GameServer = new Server(httpServer, {
    cors: { origin: options.corsOrigins.length > 0 ? options.corsOrigins : false },
    maxHttpBufferSize: 16 * 1024,
    serveClient: false,
  });
  const perMinute = options.entryRequestsPerMinute;
  const entryLimiter = new KeyedRateLimiter(perMinute, perMinute / 60, now);

  const channel: ClientChannel = {
    emit(socketId, event, ...args) {
      io.to(socketId).emit(event, ...args);
    },
    detach(socketId, reason) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket === undefined) return;
      socket.data.session = null;
      socket.emit('room:closed', reason);
    },
  };

  const attach = (manager: RoomManager): void => {
    io.on('connection', (socket: GameSocket) => {
      metrics.addSocket();
      socket.data.session = null;
      socket.data.bucket = new TokenBucket(40, 20, now);
      const address = resolveClientIp(
        socket.handshake.address,
        socket.handshake.headers['x-forwarded-for'],
        options.trustedProxies,
      );

      /** Validates, rate-limits and serializes one handler; failures never leak details. */
      const handle = (
        ack: unknown,
        options: { entry?: boolean },
        run: () => Promise<Ack>,
      ): void => {
        if (!socket.data.bucket.take() || (options.entry && !entryLimiter.take(address))) {
          respond(ack, { ok: false, errorCode: 'RATE_LIMITED' });
          return;
        }
        const started = performance.now();
        run().then(
          (result) => {
            metrics.recordLatency(performance.now() - started);
            respond(ack, result);
          },
          (error: unknown) => {
            metrics.recordLatency(performance.now() - started);
            metrics.recordInternalError();
            console.error('Socket handler failed', error instanceof Error ? error.message : error);
            respond(ack, { ok: false, errorCode: 'INTERNAL_ERROR' });
          },
        );
      };

      const bindSession = async (session: Session | undefined): Promise<void> => {
        const previous = socket.data.session;
        if (previous && session && previous.roomId !== session.roomId) {
          await manager.disconnect(socket.id, previous);
        }
        if (session) socket.data.session = session;
      };

      socket.on('room:create', (payload, ack) => {
        handle(ack, { entry: true }, async () => {
          const parsed = createRoomSchema.safeParse(payload);
          if (!parsed.success) {
            metrics.recordCommand(false);
            return { ok: false, errorCode: 'INVALID_PAYLOAD' };
          }
          const { ack: result, session } = await manager.create(
            socket.id,
            parsed.data.nickname,
            parsed.data.deckLanguage,
          );
          metrics.recordCommand(result.ok);
          await bindSession(session);
          return result;
        });
      });

      socket.on('room:createSolo', (payload, ack) => {
        handle(ack, { entry: true }, async () => {
          const parsed = createSoloSchema.safeParse(payload);
          if (!parsed.success) {
            metrics.recordCommand(false);
            return { ok: false, errorCode: 'INVALID_PAYLOAD' };
          }
          const { ack: result, session } = await manager.createSolo(socket.id, parsed.data);
          metrics.recordCommand(result.ok);
          await bindSession(session);
          return result;
        });
      });

      socket.on('room:join', (payload, ack) => {
        handle(ack, { entry: true }, async () => {
          const parsed = joinRoomSchema.safeParse(payload);
          if (!parsed.success) {
            metrics.recordCommand(false);
            return { ok: false, errorCode: 'INVALID_PAYLOAD' };
          }
          const { ack: result, session } = await manager.join(
            socket.id,
            parsed.data.code,
            parsed.data.nickname,
          );
          metrics.recordCommand(result.ok);
          await bindSession(session);
          return result;
        });
      });

      socket.on('room:resume', (payload, ack) => {
        handle(ack, { entry: true }, async () => {
          metrics.recordReconnectAttempt();
          const parsed = resumeRoomSchema.safeParse(payload);
          if (!parsed.success) {
            metrics.recordReconnectFailure();
            return { ok: false, errorCode: 'INVALID_PAYLOAD' };
          }
          const { ack: result, session } = await manager.resume(
            socket.id,
            parsed.data.code,
            parsed.data.token,
          );
          if (result.ok) metrics.recordReconnectSuccess();
          else metrics.recordReconnectFailure();
          await bindSession(session);
          return result;
        });
      });

      for (const event of MUTATION_EVENTS) {
        const schema = envelopeSchema(event);
        socket.on(event as 'game:draw', (envelope: unknown, ack: unknown) => {
          handle(ack, {}, async () => {
            const session = socket.data.session;
            if (session === null) {
              metrics.recordCommand(false);
              return { ok: false, errorCode: 'NOT_AUTHENTICATED' };
            }
            const parsed = schema.safeParse(envelope);
            if (!parsed.success) {
              metrics.recordCommand(false);
              return { ok: false, errorCode: 'INVALID_PAYLOAD' };
            }
            return manager.mutate(session, event, parsed.data);
          });
        });
      }

      socket.on('disconnect', (reason) => {
        metrics.removeSocket();
        const session = socket.data.session;
        if (session && isUnexpectedDisconnect(reason)) metrics.recordUnexpectedDisconnect();
        if (session) void manager.disconnect(socket.id, session);
      });
    });
  };

  return { io, attach, channel };
}
