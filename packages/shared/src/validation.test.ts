import { describe, expect, it } from 'vitest';
import {
  createRoomSchema,
  createSoloSchema,
  envelopeSchema,
  joinRoomSchema,
  MUTATION_EVENTS,
  mutationPayloadSchemas,
} from './contracts.js';
import {
  evaluationModeSchema,
  nicknameKey,
  nicknameSchema,
  roomCodeSchema,
  timerSettingsSchema,
} from './validation.js';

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

  it('accepts an optional voting timer with the same limits', () => {
    const base = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
    expect(timerSettingsSchema.safeParse({ ...base, voteMs: null }).success).toBe(true);
    expect(timerSettingsSchema.safeParse({ ...base, voteMs: 60_000 }).success).toBe(true);
    expect(timerSettingsSchema.safeParse({ ...base, voteMs: 9_999 }).success).toBe(false);
    expect(timerSettingsSchema.safeParse({ ...base, voteMs: 3_600_001 }).success).toBe(false);
    expect(timerSettingsSchema.safeParse({ ...base, voteMs: 10_500.5 }).success).toBe(false);
  });

  it('accepts 3 to 8 starting comments in the lobby and in solo, and lets old clients omit them', () => {
    const timers = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
    const solo = { nickname: 'Ada', botCount: 2, difficulty: 'normal', speed: 'fast', timers };
    const lobby = mutationPayloadSchemas['room:updateSettings'];
    expect(lobby.safeParse({ timers }).success).toBe(true);
    expect(createSoloSchema.safeParse(solo).success).toBe(true);
    for (const [startingComments, ok] of [
      [2, false],
      [3, true],
      [8, true],
      [9, false],
      [4.5, false],
      ['5', false],
    ] as const) {
      expect(lobby.safeParse({ timers, startingComments }).success).toBe(ok);
      expect(createSoloSchema.safeParse({ ...solo, startingComments }).success).toBe(ok);
    }
  });

  it('validates the evaluation mode and the vote payload strictly', () => {
    const timers = { normalTurnMs: null, reactionMs: null, evaluationMs: null };
    const settings = mutationPayloadSchemas['room:updateSettings'];
    expect(settings.safeParse({ timers }).success).toBe(true);
    expect(settings.safeParse({ timers, evaluationMode: 'vote' }).success).toBe(true);
    expect(settings.safeParse({ timers, evaluationMode: 'host' }).success).toBe(true);
    expect(settings.safeParse({ timers, evaluationMode: 'jury' }).success).toBe(false);
    expect(evaluationModeSchema.safeParse('vote').success).toBe(true);
    const castVote = envelopeSchema('game:castVote');
    const envelope = { commandId: 'abcdefgh', expectedVersion: 4 };
    expect(castVote.safeParse({ ...envelope, payload: { commentInstanceId: 'c1' } }).success).toBe(
      true,
    );
    expect(castVote.safeParse({ ...envelope, payload: {} }).success).toBe(false);
    expect(
      castVote.safeParse({ ...envelope, payload: { commentInstanceId: 'c1', voterId: 'p2' } })
        .success,
    ).toBe(false);
    expect(MUTATION_EVENTS).toContain('game:castVote');
    expect(MUTATION_EVENTS.some((event) => event.includes('syncVote'))).toBe(false);
  });

  it('validates the host pause payload strictly', () => {
    const pause = envelopeSchema('room:pause');
    const envelope = { commandId: 'abcdefgh', expectedVersion: 2 };
    expect(pause.safeParse({ ...envelope, payload: { paused: true } }).success).toBe(true);
    expect(pause.safeParse({ ...envelope, payload: { paused: false } }).success).toBe(true);
    expect(pause.safeParse({ ...envelope, payload: {} }).success).toBe(false);
    expect(pause.safeParse({ ...envelope, payload: { paused: 'yes' } }).success).toBe(false);
    expect(pause.safeParse({ ...envelope, payload: { paused: true, until: 5 } }).success).toBe(
      false,
    );
    expect(MUTATION_EVENTS).toContain('room:pause');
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

describe('deck language', () => {
  it('is optional and accepts only the shipped decks', () => {
    expect(createRoomSchema.safeParse({ nickname: 'Ada' }).success).toBe(true);
    expect(createRoomSchema.safeParse({ nickname: 'Ada', deckLanguage: 'en' }).success).toBe(true);
    expect(createRoomSchema.safeParse({ nickname: 'Ada', deckLanguage: 'de' }).success).toBe(false);
  });
});
