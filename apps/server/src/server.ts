import { loadCatalog } from '@son-yorum/content';
import type { ContentCatalog } from '@son-yorum/engine';
import type { BotSpeed } from '@son-yorum/shared';
import type pg from 'pg';
import { createAppServer } from './app.js';
import type { ServerConfig } from './config.js';
import { migrate } from './persistence/db.js';
import { deleteExpiredFeedback, insertFeedback } from './persistence/feedback.js';
import { RoomStore } from './persistence/store.js';
import { RoomManager } from './rooms/manager.js';
import { KeyedRateLimiter } from './security/rateLimit.js';
import { createSocketServer, type GameServer } from './transport/socket.js';

export interface RunningServer {
  port: number;
  io: GameServer;
  manager: RoomManager;
  close: () => Promise<void>;
}

export interface StartOptions {
  config: ServerConfig;
  pool: pg.Pool;
  catalog?: ContentCatalog;
  now?: () => number;
  paceBot?: (speed: BotSpeed, deadlineMs: number | null, seed: number) => number;
}

export async function startServer(options: StartOptions): Promise<RunningServer> {
  const { config, pool } = options;
  await migrate(pool);
  const store = new RoomStore(pool);
  const feedbackLimiter = new KeyedRateLimiter(5, 5 / 60, options.now ?? Date.now);
  const httpServer = createAppServer({
    checkDatabase: async () => {
      await pool.query('SELECT 1');
    },
    corsOrigins: config.corsOrigins,
    saveFeedback: (input) => insertFeedback(pool, input),
    allowFeedback: (ip) => feedbackLimiter.take(ip),
    trustedProxies: config.trustedProxies,
  });
  const { io, attach, channel } = createSocketServer(httpServer, {
    corsOrigins: config.corsOrigins,
    entryRequestsPerMinute: config.entryRequestsPerMinute,
    trustedProxies: config.trustedProxies,
    ...(options.now ? { now: options.now } : {}),
  });
  const manager = new RoomManager({
    store,
    channel,
    config,
    catalog: options.catalog ?? loadCatalog(),
    ...(options.now ? { now: options.now } : {}),
    ...(options.paceBot ? { paceBot: options.paceBot } : {}),
  });
  attach(manager);
  await manager.markAllEmpty();

  const sweepTimer = setInterval(() => {
    const now = new Date(options.now?.() ?? Date.now());
    Promise.all([manager.sweep(), deleteExpiredFeedback(pool, now)]).catch((error: unknown) => {
      console.error('Sweep failed', error instanceof Error ? error.message : error);
    });
  }, config.sweepIntervalMs);
  sweepTimer.unref();

  await new Promise<void>((resolve) => httpServer.listen(config.port, resolve));
  const address = httpServer.address();
  const port = typeof address === 'object' && address ? address.port : config.port;

  return {
    port,
    io,
    manager,
    close: async () => {
      clearInterval(sweepTimer);
      await manager.shutdown();
      await io.close();
    },
  };
}
