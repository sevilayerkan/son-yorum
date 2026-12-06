import { loadCatalog } from '@son-yorum/content';
import type { ContentCatalog } from '@son-yorum/engine';
import type pg from 'pg';
import { createAppServer } from './app.js';
import type { ServerConfig } from './config.js';
import { migrate } from './persistence/db.js';
import { RoomStore } from './persistence/store.js';
import { RoomManager } from './rooms/manager.js';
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
}

export async function startServer(options: StartOptions): Promise<RunningServer> {
  const { config, pool } = options;
  await migrate(pool);
  const store = new RoomStore(pool);
  const httpServer = createAppServer(async () => {
    await pool.query('SELECT 1');
  });
  const { io, attach, channel } = createSocketServer(httpServer, {
    corsOrigins: config.corsOrigins,
    entryRequestsPerMinute: config.entryRequestsPerMinute,
    ...(options.now ? { now: options.now } : {}),
  });
  const manager = new RoomManager({
    store,
    channel,
    config,
    catalog: options.catalog ?? loadCatalog(),
    ...(options.now ? { now: options.now } : {}),
  });
  attach(manager);
  await manager.markAllEmpty();

  const sweepTimer = setInterval(() => {
    manager.sweep().catch((error: unknown) => {
      console.error('Room sweep failed', error instanceof Error ? error.message : error);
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
