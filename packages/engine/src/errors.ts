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
  | 'DRAW_ALREADY_USED'
  | 'NO_CARDS_AVAILABLE'
  | 'CARD_NOT_IN_HAND'
  | 'INVALID_SELECTION'
  | 'NO_SELECTION'
  | 'SELECTION_LOCKED'
  | 'INVALID_WINNER';

export interface EngineError {
  code: EngineErrorCode;
  message: string;
}

export function engineError(code: EngineErrorCode, message: string): EngineError {
  return { code, message };
}
