export type EngineErrorCode =
  | 'INVALID_PLAYER_COUNT'
  | 'INVALID_PLAYERS'
  | 'INVALID_CONTENT'
  | 'INSUFFICIENT_CONTENT'
  | 'UNKNOWN_COMMAND'
  | 'UNKNOWN_PLAYER'
  | 'PLAYER_NOT_ACTIVE'
  | 'NOT_OWNER'
  | 'INVALID_PHASE'
  | 'NOT_YOUR_TURN'
  | 'ATTACK_PENDING'
  | 'NO_PENDING_ATTACK'
  | 'NOT_ATTACK_TARGET'
  | 'DRAW_ALREADY_USED'
  | 'NO_CARDS_AVAILABLE'
  | 'CARD_NOT_IN_HAND'
  | 'INVALID_CARD'
  | 'CARD_NOT_PLAYABLE'
  | 'ACTIVE_LIMIT_REACHED'
  | 'SHADOW_BANNED'
  | 'INVALID_TARGET'
  | 'TARGET_PROTECTED'
  | 'NOTHING_TO_COPY'
  | 'INVALID_SELECTION'
  | 'INVALID_TEXT'
  | 'NO_SELECTION'
  | 'SELECTION_LOCKED'
  | 'NOT_ENOUGH_CARDS'
  | 'NOTE_PENDING'
  | 'NO_NOTE_PENDING'
  | 'NO_PIN_PENDING'
  | 'CANNOT_CALL_LAST'
  | 'INVALID_WINNER'
  | 'JOIN_CLOSED'
  | 'ROOM_FULL'
  | 'OWNER_MUST_TRANSFER'
  | 'NOTHING_TO_DO';

export interface EngineError {
  code: EngineErrorCode;
  message: string;
}

export function engineError(code: EngineErrorCode, message: string): EngineError {
  return { code, message };
}
