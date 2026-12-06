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

/** Drops feedback older than the published retention. Returns how many rows were removed. */
export async function deleteExpiredFeedback(pool: pg.Pool, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - RETENTION_MS);
  const result = await pool.query('DELETE FROM feedback WHERE created_at < $1', [cutoff]);
  return result.rowCount ?? 0;
}
