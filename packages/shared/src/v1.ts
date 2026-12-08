import { z } from 'zod';
import {
  graphemeLength,
  hasControlCharacter,
  idSchema,
  timerDurationSchema,
} from './validation.js';

/**
 * Turn-engine payload schemas. They are not part of `mutationPayloadSchemas`,
 * so the running server does not accept these socket events yet.
 * Register them in the phase that replaces the phase reducer, then delete the
 * legacy event schemas that phase no longer serves.
 *
 * Imported as `@son-yorum/shared/v1`, not from the package root. The web app
 * imports the root barrel, and these unused schemas must not enter that bundle.
 * Phase names and the grapheme cap are literals so this file does not import
 * the engine. `v1Contract.test.ts` checks them against the engine constants.
 */
export const V1_PHASE_NAMES = ['TURN', 'EVALUATION', 'PIN_BONUS', 'FINISHED'] as const;
export const V1_KEYBOARD_GRAPHEMES = 280;

export const v1PhaseSchema = z.enum(V1_PHASE_NAMES);

export const v1TimerSettingsSchema = z.strictObject({
  normalTurnMs: timerDurationSchema,
  reactionMs: timerDurationSchema,
  evaluationMs: timerDurationSchema,
});

const keyboardTextSchema = z
  .string()
  .max(1600)
  .refine((value) => !hasControlCharacter(value), 'invalid characters')
  .refine(
    (value) => {
      const count = graphemeLength(value.trim());
      return count >= 1 && count <= V1_KEYBOARD_GRAPHEMES;
    },
    `1-${String(V1_KEYBOARD_GRAPHEMES)} graphemes`,
  );

export const v1MutationPayloadSchemas = {
  'game:playComment': z.strictObject({
    instanceIds: z.array(idSchema).min(1).max(2),
    floodId: idSchema.optional(),
    pinId: idSchema.optional(),
  }),
  'game:playSpecial': z.strictObject({ instanceId: idSchema }),
  'game:keepDrawn': z.strictObject({}),
  'game:playDrawn': z.strictObject({}),
  'game:cancelChoice': z.strictObject({}),
  'game:confirmChoice': z.strictObject({
    targetId: idSchema.optional(),
    cardIds: z.array(idSchema).max(2).optional(),
  }),
  'game:submitKeyboard': z.strictObject({
    instanceId: idSchema,
    text: keyboardTextSchema,
  }),
  'game:chooseWinner': z.strictObject({ commentInstanceId: idSchema }),
} as const;

/** Public event bodies. `strictObject` rejects keyboard text and card instance ids. */
export const v1PublicEventSchemas = {
  turnAdvanced: z.strictObject({ type: z.literal('turnAdvanced'), playerId: idSchema }),
  commentSubmitted: z.strictObject({
    type: z.literal('commentSubmitted'),
    playerId: idSchema,
  }),
  drawDecisionOpened: z.strictObject({
    type: z.literal('drawDecisionOpened'),
    playerId: idSchema,
  }),
  tweetReset: z.strictObject({
    type: z.literal('tweetReset'),
    actorId: idSchema,
    tweetContentId: idSchema,
  }),
  sonYorumGraceStarted: z.strictObject({
    type: z.literal('sonYorumGraceStarted'),
    playerId: idSchema,
  }),
  cardsMinted: z.strictObject({
    type: z.literal('cardsMinted'),
    count: z.number().int().positive(),
  }),
} as const;
