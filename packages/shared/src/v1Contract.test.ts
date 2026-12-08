import { V1_KEYBOARD_GRAPHEME_MAX, V1_PHASES } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import { envelopeSchema } from './contracts.js';
import {
  V1_KEYBOARD_GRAPHEMES,
  V1_PHASE_NAMES,
  v1MutationPayloadSchemas,
  v1PhaseSchema,
  v1PublicEventSchemas,
  v1TimerSettingsSchema,
} from './v1.js';

const unlimited = { normalTurnMs: null, reactionMs: null, evaluationMs: null };

describe('V1 contracts', () => {
  it('matches the engine phase names and grapheme cap', () => {
    expect([...V1_PHASE_NAMES]).toEqual([...V1_PHASES]);
    expect(V1_KEYBOARD_GRAPHEMES).toBe(V1_KEYBOARD_GRAPHEME_MAX);
  });

  it('accepts the three lobby timers and rejects the legacy four-field object', () => {
    expect(v1TimerSettingsSchema.safeParse(unlimited).success).toBe(true);
    expect(v1TimerSettingsSchema.safeParse({ ...unlimited, reactionMs: 10_000 }).success).toBe(
      true,
    );
    expect(v1TimerSettingsSchema.safeParse({ ...unlimited, reactionMs: 9_999 }).success).toBe(
      false,
    );
    expect(v1TimerSettingsSchema.safeParse({ ...unlimited, evaluationMs: 3_600_001 }).success).toBe(
      false,
    );
    expect(
      v1TimerSettingsSchema.safeParse({
        specialTurnMs: null,
        selectionMs: null,
        attackResponseMs: null,
        discussionMs: null,
      }).success,
    ).toBe(false);
    expect(v1TimerSettingsSchema.safeParse({ ...unlimited, extra: 1 }).success).toBe(false);
  });

  it('accepts turn phases and rejects the phase-engine names', () => {
    expect(v1PhaseSchema.safeParse('TURN').success).toBe(true);
    expect(v1PhaseSchema.safeParse('EVALUATION').success).toBe(true);
    expect(v1PhaseSchema.safeParse('PIN_BONUS').success).toBe(true);
    expect(v1PhaseSchema.safeParse('FINISHED').success).toBe(true);
    expect(v1PhaseSchema.safeParse('SPECIAL_TURNS').success).toBe(false);
    expect(v1PhaseSchema.safeParse('DISCUSSION').success).toBe(false);
  });

  it('checks future command payloads without replacing the live chooseWinner event', () => {
    expect(
      v1MutationPayloadSchemas['game:playComment'].safeParse({ instanceIds: ['c1'] }).success,
    ).toBe(true);
    expect(
      v1MutationPayloadSchemas['game:playComment'].safeParse({ instanceIds: [] }).success,
    ).toBe(false);
    expect(
      v1MutationPayloadSchemas['game:submitKeyboard'].safeParse({
        instanceId: 'k1',
        text: 'ş'.repeat(280),
      }).success,
    ).toBe(true);
    expect(
      v1MutationPayloadSchemas['game:submitKeyboard'].safeParse({
        instanceId: 'k1',
        text: '👍'.repeat(280),
      }).success,
    ).toBe(true);
    expect(
      v1MutationPayloadSchemas['game:submitKeyboard'].safeParse({
        instanceId: 'k1',
        text: 'ş'.repeat(281),
      }).success,
    ).toBe(false);
    expect(
      v1MutationPayloadSchemas['game:chooseWinner'].safeParse({ commentInstanceId: 'c1' }).success,
    ).toBe(true);
    expect(
      v1MutationPayloadSchemas['game:chooseWinner'].safeParse({ winnerId: 'p1' }).success,
    ).toBe(false);

    const live = envelopeSchema('game:chooseWinner');
    expect(
      live.safeParse({ commandId: 'abcdefgh', expectedVersion: 1, payload: { winnerId: 'p1' } })
        .success,
    ).toBe(false);
    expect(
      live.safeParse({
        commandId: 'abcdefgh',
        expectedVersion: 1,
        payload: { commentInstanceId: 'c1' },
      }).success,
    ).toBe(true);
  });

  it('keeps keyboard text and drawn card ids out of public events', () => {
    expect(
      v1PublicEventSchemas.commentSubmitted.safeParse({ type: 'commentSubmitted', playerId: 'p1' })
        .success,
    ).toBe(true);
    expect(
      v1PublicEventSchemas.commentSubmitted.safeParse({
        type: 'commentSubmitted',
        playerId: 'p1',
        keyboardText: 'gizli',
      }).success,
    ).toBe(false);
    expect(
      v1PublicEventSchemas.drawDecisionOpened.safeParse({
        type: 'drawDecisionOpened',
        playerId: 'p1',
        instanceId: 'card-9',
      }).success,
    ).toBe(false);
  });
});
