import type { AwaitKind } from './types.js';

export type GameCommand =
  | {
      type: 'playComment';
      actorId: string;
      instanceIds: string[];
      floodId?: string;
      pinId?: string;
    }
  | { type: 'playSpecial'; actorId: string; instanceId: string }
  | { type: 'confirmChoice'; actorId: string; targetId?: string; cardIds?: string[] }
  | { type: 'cancelChoice'; actorId: string }
  | { type: 'submitKeyboard'; actorId: string; instanceId: string; text: string }
  | { type: 'saveKeyboard'; actorId: string; text: string }
  | { type: 'drawCard'; actorId: string }
  | { type: 'keepDrawn'; actorId: string }
  | { type: 'playDrawn'; actorId: string }
  | {
      type: 'respondAttack';
      actorId: string;
      action: 'accept' | 'redirect' | 'shield' | 'verify';
      instanceId?: string;
      targetId?: string;
    }
  | { type: 'callLast'; actorId: string }
  | { type: 'reportLast'; actorId: string; targetId: string }
  | { type: 'chooseWinner'; actorId: string; commentInstanceId: string }
  | { type: 'castVote'; actorId: string; commentInstanceId: string }
  /** System only. Re-checks whether voting is complete after connections or members change. */
  | { type: 'syncVote'; actorId: string }
  | { type: 'pinDiscard'; actorId: string; instanceId: string }
  | { type: 'approveJoin'; actorId: string; playerId: string; nickname: string }
  | { type: 'leaveGame'; actorId: string }
  | { type: 'transferOwner'; actorId: string; newOwnerId: string }
  | { type: 'autoAct'; actorId: string; kind: AwaitKind }
  | { type: 'connectionLapsed'; actorId: string }
  | { type: 'reconnect'; actorId: string; restore: boolean };

export type GameCommandType = GameCommand['type'];
