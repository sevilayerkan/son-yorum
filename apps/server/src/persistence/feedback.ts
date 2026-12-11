import { FEEDBACK_RETENTION_DAYS, type feedbackSchema } from '@son-yorum/shared';
import type { z } from 'zod';
import type pg from 'pg';
import { generateId } from '../security/tokens.js';

const RETENTION_MS = FEEDBACK_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type FeedbackInput = z.output<typeof feedbackSchema>;

export async function insertFeedback(pool: pg.Pool, input: FeedbackInput): Promise<void> {
  await pool.query('INSERT INTO feedback (id, category, email, message) VALUES ($1, $2, $3, $4)', [
    generateId(),
    input.category,
    input.email,
    input.message,
  ]);
}

export interface FeedbackListQuery {
  category: FeedbackInput['category'] | null;
  from: Date | null;
  to: Date | null;
  limit: number;
  offset: number;
}

export interface FeedbackListItem {
  id: string;
  category: string;
  email: string | null;
  message: string;
  createdAt: string;
}

export async function listFeedback(
  pool: pg.Pool,
  query: FeedbackListQuery,
): Promise<{ total: number; items: FeedbackListItem[] }> {
  const params = [query.category, query.from, query.to] as const;
  const where = `
    ($1::text IS NULL OR category = $1)
    AND ($2::timestamptz IS NULL OR created_at >= $2)
    AND ($3::timestamptz IS NULL OR created_at < $3)
  `;
  const total = await pool.query<Record<string, unknown>>(
    `SELECT COUNT(*)::int AS total FROM feedback WHERE ${where}`,
    [...params],
  );
  const rows = await pool.query<Record<string, unknown>>(
    `SELECT id::text, category, email, message, created_at
     FROM feedback
     WHERE ${where}
     ORDER BY created_at DESC, id DESC
     LIMIT $4 OFFSET $5`,
    [...params, query.limit, query.offset],
  );
  const count = total.rows[0]?.total;
  return {
    total: typeof count === 'number' ? count : Number(count ?? 0),
    items: rows.rows.map((row) => ({
      id: String(row.id),
      category: String(row.category),
      email: typeof row.email === 'string' ? row.email : null,
      message: String(row.message),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : new Date(String(row.created_at)).toISOString(),
    })),
  };
}

/** Drops feedback older than the published retention. Returns how many rows were removed. */
export async function deleteExpiredFeedback(pool: pg.Pool, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - RETENTION_MS);
  const result = await pool.query('DELETE FROM feedback WHERE created_at < $1', [cutoff]);
  return result.rowCount ?? 0;
}
