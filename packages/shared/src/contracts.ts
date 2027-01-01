import type {
  EngineErrorCode,
  EvaluationMode,
  GameEvent,
  PrivateGameView,
  PublicGameView,
  TimerSettings,
} from '@son-yorum/engine';
import { z } from 'zod';
import {
  commandIdSchema,
  deckLanguageSchema,
  evaluationModeSchema,
  startingCommentsSchema,
  graphemeLength,
  hasControlCharacter,
  idSchema,
  nicknameSchema,
  roomCodeSchema,
  timerSettingsSchema,
  type DeckLanguage,
  tokenSchema,
} from './validation.js';

export type RoomErrorCode =
  | 'INVALID_PAYLOAD'
  | 'RATE_LIMITED'
  | 'ROOM_NOT_FOUND'
  | 'INVALID_TOKEN'
  | 'NOT_AUTHENTICATED'
  | 'NICKNAME_TAKEN'
  | 'ROOM_FULL'
  | 'NOT_OWNER'
  | 'NOT_A_PLAYER'
  | 'NOT_IN_LOBBY'
  | 'NOT_ENOUGH_PLAYERS'
  | 'GAME_NOT_RUNNING'
  | 'GAME_NOT_FINISHED'
  | 'STALE_VERSION'
  | 'UNSUPPORTED_SNAPSHOT'
  | 'UNKNOWN_MEMBER'
  | 'SOLO_PRIVATE'
  | 'GAME_PAUSED'
  | 'INTERNAL_ERROR';

export type ErrorCode = RoomErrorCode | EngineErrorCode;

export type Ack<T extends object = object> =
  ({ ok: true } & T) | { ok: false; errorCode: ErrorCode; version?: number };

export type MemberRole = 'player' | 'pending';
export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface MemberView {
  id: string;
  nickname: string;
  role: MemberRole;
  joinOrder: number;
  connected: boolean;
  bot: boolean;
}

export interface RoomView {
  code: string;
  version: number;
  status: RoomStatus;
  ownerId: string;
  mode: 'multiplayer' | 'single';
  settings: {
    timers: TimerSettings;
    evaluationMode: EvaluationMode;
    startingComments: number;
    deckLanguage: DeckLanguage;
    /** Every comment card is a picture, and pictures repeat to fill the deck. */
    capsOnly: boolean;
  };
  members: MemberView[];
  selfId: string;
  /** True while play cannot continue: the host stopped it or too few players are connected. */
  paused: boolean;
  /** True while the host stopped the game. Only the host resumes it. */
  hostPaused: boolean;
}

export interface PublicGameMessage extends PublicGameView {
  /** When the current wait times out, or null without a timer. */
  deadlineAt: number | null;
  disconnectedPlayerIds: string[];
}

export interface GameEventsMessage {
  version: number;
  events: GameEvent[];
  /** Host resume replaces the local activity list instead of appending. */
  replace?: boolean;
}

export interface SessionInfo {
  roomCode: string;
  playerId: string;
  token: string;
  role: MemberRole;
}

/** Server → client events. */
export interface ServerToClientEvents {
  'room:state': (view: RoomView) => void;
  'room:closed': (reason: 'rejected' | 'removed' | 'expired' | 'replaced') => void;
  'game:publicState': (view: PublicGameMessage) => void;
  'game:privateState': (view: PrivateGameView) => void;
  'game:event': (message: GameEventsMessage) => void;
}

export const createRoomSchema = z.strictObject({
  nickname: nicknameSchema,
  deckLanguage: deckLanguageSchema.optional(),
});
export const botDifficultySchema = z.enum(['easy', 'normal', 'hard']);
export const botSpeedSchema = z.enum(['fast', 'normal', 'slow']);
export type BotDifficulty = z.infer<typeof botDifficultySchema>;
export type BotSpeed = z.infer<typeof botSpeedSchema>;
export const createSoloSchema = z.strictObject({
  nickname: nicknameSchema,
  botCount: z.number().int().min(1).max(15),
  difficulty: botDifficultySchema,
  speed: botSpeedSchema,
  timers: timerSettingsSchema,
  startingComments: startingCommentsSchema.optional(),
  deckLanguage: deckLanguageSchema.optional(),
  capsOnly: z.boolean().optional(),
});
export const joinRoomSchema = z.strictObject({ code: roomCodeSchema, nickname: nicknameSchema });
export const resumeRoomSchema = z.strictObject({ code: roomCodeSchema, token: tokenSchema });

const keyboardTextSchema = z
  .string()
  .max(1600)
  .refine((value) => !hasControlCharacter(value), 'invalid characters')
  .refine((value) => {
    const count = graphemeLength(value.trim());
    return count >= 1 && count <= 280;
  }, '1-280 graphemes');

/** Payload schemas of every versioned mutation, keyed by socket event name. */
export const mutationPayloadSchemas = {
  'room:approve': z.strictObject({ playerId: idSchema }),
  'room:reject': z.strictObject({ playerId: idSchema }),
  'room:leave': z.strictObject({}),
  /** Omitted settings keep their current value. */
  'room:updateSettings': z.strictObject({
    timers: timerSettingsSchema,
    evaluationMode: evaluationModeSchema.optional(),
    startingComments: startingCommentsSchema.optional(),
    deckLanguage: deckLanguageSchema.optional(),
    capsOnly: z.boolean().optional(),
  }),
  'room:transferOwner': z.strictObject({ playerId: idSchema }),
  /** Host only, while a game is running. Freezes every clock and rejects game commands. */
  'room:pause': z.strictObject({ paused: z.boolean() }),
  'game:start': z.strictObject({}),
  'game:rematch': z.strictObject({}),
  'game:draw': z.strictObject({}),
  'game:keepDrawn': z.strictObject({}),
  'game:playDrawn': z.strictObject({}),
  'game:cancelChoice': z.strictObject({}),
  'game:playSpecial': z.strictObject({ instanceId: idSchema }),
  'game:confirmChoice': z.strictObject({
    targetId: idSchema.optional(),
    cardIds: z.array(idSchema).max(2).optional(),
  }),
  'game:playComment': z.strictObject({
    instanceIds: z.array(idSchema).max(2),
    floodId: idSchema.optional(),
    pinId: idSchema.optional(),
  }),
  'game:submitKeyboard': z.strictObject({ instanceId: idSchema, text: keyboardTextSchema }),
  'game:saveKeyboard': z.strictObject({ text: z.string().max(1600) }),
  'game:attackRespond': z.strictObject({
    action: z.enum(['accept', 'redirect', 'shield', 'verify']),
    instanceId: idSchema.optional(),
    targetId: idSchema.optional(),
  }),
  'game:pinDiscard': z.strictObject({ instanceId: idSchema }),
  'game:callLast': z.strictObject({}),
  'game:reportLast': z.strictObject({ targetId: idSchema }),
  'game:chooseWinner': z.strictObject({ commentInstanceId: idSchema }),
  'game:castVote': z.strictObject({ commentInstanceId: idSchema }),
} as const;

export type MutationEvent = keyof typeof mutationPayloadSchemas;
export type MutationPayload<E extends MutationEvent> = z.infer<(typeof mutationPayloadSchemas)[E]>;

export const MUTATION_EVENTS = Object.keys(mutationPayloadSchemas) as MutationEvent[];

export function envelopeSchema<E extends MutationEvent>(event: E) {
  return z.strictObject({
    commandId: commandIdSchema,
    expectedVersion: z.number().int().min(0),
    payload: mutationPayloadSchemas[event],
  });
}

export interface MutationEnvelope<E extends MutationEvent> {
  commandId: string;
  expectedVersion: number;
  payload: MutationPayload<E>;
}

export type MutationAck = Ack<{ version: number }>;

/** Client → server events. Every handler answers through the acknowledgement callback. */
export type ClientToServerEvents = {
  'room:create': (
    payload: z.input<typeof createRoomSchema>,
    ack: (result: Ack<SessionInfo>) => void,
  ) => void;
  'room:createSolo': (
    payload: z.input<typeof createSoloSchema>,
    ack: (result: Ack<SessionInfo>) => void,
  ) => void;
  'room:join': (
    payload: z.input<typeof joinRoomSchema>,
    ack: (result: Ack<SessionInfo>) => void,
  ) => void;
  'room:resume': (
    payload: z.input<typeof resumeRoomSchema>,
    ack: (result: Ack<{ playerId: string; version: number }>) => void,
  ) => void;
} & {
  [E in MutationEvent]: (envelope: MutationEnvelope<E>, ack: (result: MutationAck) => void) => void;
};
