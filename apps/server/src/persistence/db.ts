import pg from 'pg';
import { sanitizeDbError } from './dbError.js';
import { MIGRATIONS } from './migrations.js';

export function createPool(databaseUrl: string, options?: { max?: number }): pg.Pool {
  if (databaseUrl === '') throw new Error('DATABASE_URL is not set');
  const pool = new pg.Pool({ connectionString: databaseUrl, max: options?.max ?? 10 });
  // An idle client error is emitted on the pool. Without a listener Node exits.
  pool.on('error', (error: unknown) => {
    console.error(`Idle database client failed: ${sanitizeDbError(error)}`);
  });
  return pool;
}

const MIGRATION_LOCK = 4_242_001;

export async function migrate(pool: pg.Pool): Promise<string[]> {
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const done = await client.query<{ id: string }>('SELECT id FROM schema_migrations');
    const doneIds = new Set(done.rows.map((row) => row.id));
    for (const migration of MIGRATIONS) {
      if (doneIds.has(migration.id)) continue;
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
        await client.query('COMMIT');
        applied.push(migration.id);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => undefined);
    client.release();
  }
  return applied;
}
