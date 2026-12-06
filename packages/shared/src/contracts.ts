import type {
  EngineErrorCode,
  GameEvent,
  PrivateGameView,
  PublicGameView,
  TimerSettings,
} from '@son-yorum/engine';
import { z } from 'zod';
import {
  commandIdSchema,
  idSchema,
  nicknameSchema,
  roomCodeSchema,
  timerSettingsSchema,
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
  | 'UNKNOWN_MEMBER'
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
}

export interface RoomView {
  code: string;
  version: number;
  status: RoomStatus;
  ownerId: string;
  settings: { timers: TimerSettings };
  members: MemberView[];
  selfId: string;
  paused: boolean;
}

export interface PublicGameMessage extends PublicGameView {
  /** When the current wait times out, or null without a timer. */
  deadlineAt: number | null;
  disconnectedPlayerIds: string[];
}

export interface GameEventsMessage {
  version: number;
  events: GameEvent[];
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
  'room:closed': (reason: 'rejected' | 'removed' | 'expired') => void;
  'game:publicState': (view: PublicGameMessage) => void;
  'game:privateState': (view: PrivateGameView) => void;
  'game:event': (message: GameEventsMessage) => void;
}

export const createRoomSchema = z.strictObject({ nickname: nicknameSchema });
export const joinRoomSchema = z.strictObject({ code: roomCodeSchema, nickname: nicknameSchema });
export const resumeRoomSchema = z.strictObject({ code: roomCodeSchema, token: tokenSchema });

const keyboardSchema = z.strictObject({ instanceId: idSchema, text: z.string().max(1600) });

/** Payload schemas of every versioned mutation, keyed by socket event name. */
export const mutationPayloadSchemas = {
  'room:approve': z.strictObject({ playerId: idSchema }),
  'room:reject': z.strictObject({ playerId: idSchema }),
  'room:leave': z.strictObject({}),
  'room:updateSettings': z.strictObject({ timers: timerSettingsSchema }),
  'room:transferOwner': z.strictObject({ playerId: idSchema }),
  'game:start': z.strictObject({}),
  'game:rematch': z.strictObject({}),
  'game:passSpecial': z.strictObject({}),
  'game:draw': z.strictObject({}),
  'game:exchange': z.strictObject({ instanceId: idSchema }),
  'game:playSpecial': z.strictObject({
    instanceId: idSchema,
    targetId: idSchema.optional(),
    cardIds: z.array(idSchema).max(2).optional(),
    noteCommentId: idSchema.optional(),
  }),
  'game:attackRespond': z.strictObject({
    action: z.enum(['accept', 'redirect', 'shield']),
    instanceId: idSchema.optional(),
    targetId: idSchema.optional(),
  }),
  'game:selectComment': z.strictObject({
    instanceIds: z.array(idSchema).max(2),
    keyboard: keyboardSchema.optional(),
    floodId: idSchema.optional(),
    pinId: idSchema.optional(),
  }),
  'game:lockComment': z.strictObject({}),
  'game:passComment': z.strictObject({}),
  'game:passNote': z.strictObject({}),
  'game:reselectComment': z.strictObject({ instanceId: idSchema }),
  'game:pinDiscard': z.strictObject({ instanceId: idSchema }),
  'game:callLast': z.strictObject({}),
  'game:reportLast': z.strictObject({ targetId: idSchema }),
  'game:chooseWinner': z.strictObject({ winnerId: idSchema }),
  'game:skipWinner': z.strictObject({}),
  'game:nextRound': z.strictObject({}),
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
