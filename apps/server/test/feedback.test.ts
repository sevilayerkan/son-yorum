import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteExpiredFeedback } from '../src/persistence/feedback.js';
import { startTestServer, type TestServer } from './harness.js';

let ctx: TestServer;

beforeAll(async () => {
  ctx = await startTestServer();
});

afterAll(async () => {
  await ctx.pool.query('DELETE FROM feedback WHERE message IN ($1, $2)', ['eski-not', 'yeni-not']);
  await ctx.server.close();
  await ctx.pool.end();
});

describe('feedback retention', () => {
  it('deletes messages older than 365 days and keeps newer ones', async () => {
    await ctx.pool.query(
      `INSERT INTO feedback (id, category, email, message, created_at)
       VALUES ($1, 'bug', NULL, 'eski-not', now() - interval '366 days'),
              ($2, 'bug', NULL, 'yeni-not', now())`,
      [randomUUID(), randomUUID()],
    );
    const removed = await deleteExpiredFeedback(ctx.pool, new Date());
    expect(removed).toBeGreaterThanOrEqual(1);
    const left = await ctx.pool.query<{ message: string }>(
      'SELECT message FROM feedback WHERE message IN ($1, $2)',
      ['eski-not', 'yeni-not'],
    );
    expect(left.rows.map((row) => row.message)).toEqual(['yeni-not']);
  });
});
