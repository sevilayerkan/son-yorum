export interface PlaySpecialCommand {
  type: 'playSpecial';
  actorId: string;
  instanceId: string;
  targetId?: string;
  /** Edit: the two cards to replace. Takipten çık: the card to give. */
  cardIds?: string[];
  /** Topluluk notu on a Flood entry: which of the two comments is replaced. */
  noteCommentId?: string;
}

export interface RespondAttackCommand {
  type: 'respondAttack';
  actorId: string;
  action: 'accept' | 'redirect' | 'shield';
  instanceId?: string;
  targetId?: string;
}

export interface SelectCommentCommand {
  type: 'selectComment';
  actorId: string;
  /** Comment cards: one normally, two with Flood, none with Klavye delikanlısı. */
  instanceIds: string[];
  keyboard?: { instanceId: string; text: string };
  floodId?: string;
  pinId?: string;
}

export type GameCommand =
  | { type: 'passSpecial'; actorId: string }
  | { type: 'drawCard'; actorId: string }
  | { type: 'exchangeSpecial'; actorId: string; instanceId: string }
  | PlaySpecialCommand
  | RespondAttackCommand
  | SelectCommentCommand
  | { type: 'lockComment'; actorId: string }
  | { type: 'passComment'; actorId: string }
  | { type: 'passNote'; actorId: string }
  | { type: 'reselectComment'; actorId: string; instanceId: string }
  | { type: 'pinDiscard'; actorId: string; instanceId: string }
  | { type: 'callLast'; actorId: string }
  | { type: 'reportLast'; actorId: string; targetId: string }
  | { type: 'chooseWinner'; actorId: string; winnerId: string }
  | { type: 'skipWinner'; actorId: string }
  | { type: 'nextRound'; actorId: string }
  | { type: 'approveJoin'; actorId: string; playerId: string; nickname: string }
  | { type: 'leaveGame'; actorId: string }
  | { type: 'transferOwner'; actorId: string; newOwnerId: string }
  /** Issued by the server for a disconnected or timed-out player. */
  | { type: 'autoAct'; actorId: string };

export type GameCommandType = GameCommand['type'];
