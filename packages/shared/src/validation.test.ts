import { describe, expect, it } from 'vitest';
import { envelopeSchema, joinRoomSchema } from './contracts.js';
import { nicknameKey, nicknameSchema, roomCodeSchema, timerSettingsSchema } from './validation.js';

describe('nickname', () => {
  it('trims, collapses spaces and accepts 2-16 characters', () => {
    expect(nicknameSchema.parse('  Ayşe   Nur ')).toBe('Ayşe Nur');
    expect(nicknameSchema.safeParse('A').success).toBe(false);
    expect(nicknameSchema.safeParse('ş'.repeat(16)).success).toBe(true);
    expect(nicknameSchema.safeParse('ş'.repeat(17)).success).toBe(false);
    expect(nicknameSchema.safeParse('ab\u0007c').success).toBe(false);
  });

  it('compares case-insensitively with Turkish rules', () => {
    expect(nicknameKey('İLKER')).toBe(nicknameKey('ilker'));
    expect(nicknameKey('IŞIK')).toBe(nicknameKey('ışık'));
  });
});

describe('room code', () => {
  it('accepts 6 characters from the unambiguous alphabet, any case', () => {
    expect(roomCodeSchema.parse('k7m2qx')).toBe('K7M2QX');
    expect(roomCodeSchema.safeParse('K7M2Q').success).toBe(false);
    expect(roomCodeSchema.safeParse('K7M2Q0').success).toBe(false);
    expect(roomCodeSchema.safeParse('K7M2QI').success).toBe(false);
  });
});

describe('payloads', () => {
  it('limits timers to 10 s - 60 min or unlimited', () => {
    const base = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
    expect(timerSettingsSchema.safeParse(base).success).toBe(true);
    expect(timerSettingsSchema.safeParse({ ...base, reactionMs: 9_999 }).success).toBe(false);
    expect(timerSettingsSchema.safeParse({ ...base, evaluationMs: 3_600_001 }).success).toBe(false);
    expect(
      timerSettingsSchema.safeParse({
        specialTurnMs: null,
        selectionMs: null,
        attackResponseMs: null,
        discussionMs: null,
      }).success,
    ).toBe(false);
  });

  it('rejects unknown keys and malformed envelopes', () => {
    expect(joinRoomSchema.safeParse({ code: 'K7M2QX', nickname: 'Ali', admin: true }).success).toBe(
      false,
    );
    const schema = envelopeSchema('game:reportLast');
    expect(
      schema.safeParse({ commandId: 'abcdefgh', expectedVersion: 3, payload: { targetId: 'p2' } })
        .success,
    ).toBe(true);
    expect(
      schema.safeParse({ commandId: 'ab', expectedVersion: 3, payload: { targetId: 'p2' } })
        .success,
    ).toBe(false);
    expect(
      schema.safeParse({ commandId: 'abcdefgh', expectedVersion: -1, payload: { targetId: 'p2' } })
        .success,
    ).toBe(false);
  });
});
