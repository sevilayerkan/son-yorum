import type { feedbackSchema } from '@son-yorum/shared';
import type { z } from 'zod';
import type pg from 'pg';
import { generateId } from '../security/tokens.js';

export type FeedbackInput = z.output<typeof feedbackSchema>;

export async function insertFeedback(pool: pg.Pool, input: FeedbackInput): Promise<void> {
  await pool.query('INSERT INTO feedback (id, category, email, message) VALUES ($1, $2, $3, $4)', [
    generateId(),
    input.category,
    input.email,
    input.message,
  ]);
}
