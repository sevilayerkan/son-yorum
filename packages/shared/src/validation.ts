import { STARTING_COMMENTS_MAX, STARTING_COMMENTS_MIN } from '@son-yorum/engine';
import { z } from 'zod';

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;
export const ROOM_CODE_LENGTH = 6;
/** Uppercase letters and digits without look-alikes (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TIMER_MIN_SECONDS = 10;
export const TIMER_MAX_SECONDS = 3600;

export function normalizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function nicknameKey(nickname: string): string {
  return normalizeNickname(nickname).toLocaleLowerCase('tr');
}

/** User-perceived characters. An emoji or a letter with a combining mark counts once. */
export const graphemeLength = (text: string): number =>
  Array.from(new Intl.Segmenter('tr', { granularity: 'grapheme' }).segment(text)).length;

const characterLength = graphemeLength;

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export function hasControlCharacter(text: string): boolean {
  return CONTROL_CHARS.test(text);
}

export const nicknameSchema = z
  .string()
  .max(64)
  .transform(normalizeNickname)
  .refine((value) => !CONTROL_CHARS.test(value), 'invalid characters')
  .refine(
    (value) => characterLength(value) >= NICKNAME_MIN && characterLength(value) <= NICKNAME_MAX,
    `${String(NICKNAME_MIN)}-${String(NICKNAME_MAX)} characters`,
  );

export const roomCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(
    (value) =>
      value.length === ROOM_CODE_LENGTH &&
      Array.from(value).every((c) => ROOM_CODE_ALPHABET.includes(c)),
    'invalid room code',
  );

export const idSchema = z.string().min(1).max(64);
export const tokenSchema = z.string().min(16).max(128);
export const commandIdSchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

/** Host timer: unlimited, or 10 seconds through 60 minutes. Shared by the legacy and V1 objects. */
export const timerDurationSchema = z
  .number()
  .int()
  .min(TIMER_MIN_SECONDS * 1000)
  .max(TIMER_MAX_SECONDS * 1000)
  .nullable();

export const timerSettingsSchema = z.strictObject({
  normalTurnMs: timerDurationSchema,
  reactionMs: timerDurationSchema,
  evaluationMs: timerDurationSchema,
  /** Voting clock. Optional so an older client can still save its three timers. */
  voteMs: timerDurationSchema.optional(),
});

/** Who decides the winning comment. Host selection is the default. */
export const evaluationModeSchema = z.enum(['host', 'vote']);

/** Comments in each starting hand. The guaranteed special card is not counted. */
export const startingCommentsSchema = z
  .number()
  .int()
  .min(STARTING_COMMENTS_MIN)
  .max(STARTING_COMMENTS_MAX);

/** Language of a room's tweets and comments. Each player picks their interface language separately. */
export const deckLanguageSchema = z.enum(['tr', 'en']);
export type DeckLanguage = z.infer<typeof deckLanguageSchema>;

export const FEEDBACK_CATEGORIES = ['bug', 'card', 'feature', 'content', 'other'] as const;

export const feedbackSchema = z.strictObject({
  category: z.enum(FEEDBACK_CATEGORIES),
  email: z
    .string()
    .max(200)
    .transform((value) => value.trim())
    .refine((value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'invalid email')
    .transform((value) => (value === '' ? null : value)),
  message: z
    .string()
    .max(8000)
    .transform((value) => value.trim())
    .refine((value) => !CONTROL_CHARS.test(value), 'invalid characters')
    .refine(
      (value) => characterLength(value) >= 2 && characterLength(value) <= 2000,
      '2-2000 characters',
    ),
});
