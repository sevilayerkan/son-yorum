import pg from 'pg';
import { afterEach, describe, expect, inject, it, vi } from 'vitest';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/persistence/db.js';
import { startServer, type RunningServer } from '../src/server.js';

describe('database pool resilience', () => {
  let server: RunningServer | undefined;
  let pool: pg.Pool | undefined;
  let restoreSpy: (() => void) | undefined;

  afterEach(async () => {
    restoreSpy?.();
    restoreSpy = undefined;
    await server?.close();
    server = undefined;
    await pool?.end();
    pool = undefined;
  });

  it('keeps serving after an idle connection is terminated and then reconnects', async () => {
    const databaseUrl = inject('databaseUrl');
    const database = createPool(databaseUrl, { max: 1 });
    pool = database;
    const running = await startServer({
      config: { ...loadConfig({}), port: 0, databaseUrl },
      pool: database,
    });
    server = running;
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((message: unknown) => {
      errors.push(String(message));
    });
    restoreSpy = () => {
      spy.mockRestore();
    };

    const probe = await database.connect();
    const found = await probe.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    const backend = Number(found.rows[0]?.pid);
    probe.release();
    const killer = new pg.Client({ connectionString: databaseUrl });
    await killer.connect();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('idle client error was not emitted'));
      }, 3000);
      database.once('error', () => {
        clearTimeout(timer);
        resolve();
      });
      void killer.query('SELECT pg_terminate_backend($1)', [backend]).then(
        () => killer.end(),
        (error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error('terminate failed'));
        },
      );
    });

    let status = 0;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const response = await fetch(`http://127.0.0.1:${String(running.port)}/health`);
      status = response.status;
      if (status === 200) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(status).toBe(200);
    const recovered = await database.query<{ ok: number }>('SELECT 1 AS ok');
    expect(Number(recovered.rows[0]?.ok)).toBe(1);
    const logged = errors.join('\n');
    expect(logged).toContain('Idle database client failed');
    expect(logged).not.toContain('postgres://');
    expect(logged.toLowerCase()).not.toContain('password=');
  });
});
