import { describe, expect, it } from 'vitest';
import { startTestServer, TestClient, type TestServer } from './harness.js';

async function storedSnapshot(
  server: TestServer,
  code: string,
): Promise<{
  snapshot: Record<string, unknown>;
  version: number;
}> {
  const result = await server.pool.query<{ snapshot: Record<string, unknown>; version: number }>(
    'SELECT snapshot, version FROM rooms WHERE code = $1',
    [code],
  );
  const row = result.rows[0];
  if (row === undefined) throw new Error('room row missing');
  return row;
}

describe('snapshot schema gate', () => {
  it('stamps new rooms as schema 1', async () => {
    const server = await startTestServer();
    try {
      const host = await TestClient.connect(server.url);
      const session = await host.create('Ada');
      const row = await storedSnapshot(server, session.roomCode);
      expect(row.snapshot.schemaVersion).toBe(1);
      expect(row.snapshot.game).toBeNull();
      host.close();
    } finally {
      await server.server.close();
      await server.pool.end();
    }
  });

  it('refuses an unstamped legacy row and does not write a stamp back', async () => {
    const first = await startTestServer();
    const host = await TestClient.connect(first.url);
    const session = await host.create('Ada');
    host.close();
    await first.server.close();

    const row = await storedSnapshot(first, session.roomCode);
    const unstamped = { ...row.snapshot };
    delete unstamped.schemaVersion;
    await first.pool.query('UPDATE rooms SET snapshot = $2::jsonb WHERE code = $1', [
      session.roomCode,
      JSON.stringify(unstamped),
    ]);
    const written = await storedSnapshot(first, session.roomCode);

    const second = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const back = await TestClient.connect(second.url);
      expect(await back.resume(session.roomCode, session.token)).toEqual({
        ok: false,
        errorCode: 'UNSUPPORTED_SNAPSHOT',
      });
      back.close();
      const after = await storedSnapshot(second, session.roomCode);
      expect(after.version).toBe(written.version);
      expect(after.snapshot).toEqual(written.snapshot);
      expect(after.snapshot).not.toHaveProperty('schemaVersion');
    } finally {
      await second.server.close();
      await first.pool.end();
    }
  });

  it('refuses a schema 1 turn blob that is missing the turn fields', async () => {
    const first = await startTestServer();
    const host = await TestClient.connect(first.url);
    const session = await host.create('Ada');
    host.close();
    await first.server.close();

    const row = await storedSnapshot(first, session.roomCode);
    const future = { ...row.snapshot, schemaVersion: 1, game: { phase: 'TURN' } };
    await first.pool.query('UPDATE rooms SET snapshot = $2::jsonb WHERE code = $1', [
      session.roomCode,
      JSON.stringify(future),
    ]);
    const written = await storedSnapshot(first, session.roomCode);

    const second = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const back = await TestClient.connect(second.url);
      expect(await back.resume(session.roomCode, session.token)).toEqual({
        ok: false,
        errorCode: 'UNSUPPORTED_SNAPSHOT',
      });
      const joiner = await TestClient.connect(second.url);
      expect(await joiner.join(session.roomCode, 'Bora')).toEqual({
        ok: false,
        errorCode: 'UNSUPPORTED_SNAPSHOT',
      });
      joiner.close();
      back.close();
      const after = await storedSnapshot(second, session.roomCode);
      expect(after.version).toBe(written.version);
      expect(after.snapshot).toEqual(written.snapshot);
    } finally {
      await second.server.close();
      await first.pool.end();
    }
  });

  it('refuses a legacy stamp with a turn phase and leaves the row unchanged', async () => {
    const first = await startTestServer();
    const host = await TestClient.connect(first.url);
    const session = await host.create('Ada');
    host.close();
    await first.server.close();

    const row = await storedSnapshot(first, session.roomCode);
    const mixed = { ...row.snapshot, schemaVersion: 0, game: { phase: 'EVALUATION' } };
    await first.pool.query('UPDATE rooms SET snapshot = $2::jsonb WHERE code = $1', [
      session.roomCode,
      JSON.stringify(mixed),
    ]);
    const written = await storedSnapshot(first, session.roomCode);

    const second = await startTestServer({}, { pool: first.pool, clock: first.clock });
    try {
      const back = await TestClient.connect(second.url);
      expect(await back.resume(session.roomCode, session.token)).toEqual({
        ok: false,
        errorCode: 'UNSUPPORTED_SNAPSHOT',
      });
      back.close();
      const after = await storedSnapshot(second, session.roomCode);
      expect(after.version).toBe(row.version);
      expect(after.snapshot).toEqual(written.snapshot);
    } finally {
      await second.server.close();
      await first.pool.end();
    }
  });
});
