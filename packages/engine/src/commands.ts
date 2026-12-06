export type GameCommand =
  | { type: 'passSpecial'; actorId: string }
  | { type: 'drawCard'; actorId: string }
  | { type: 'selectComment'; actorId: string; instanceIds: string[] }
  | { type: 'lockComment'; actorId: string }
  | { type: 'passComment'; actorId: string }
  | { type: 'chooseWinner'; actorId: string; winnerId: string }
  | { type: 'skipWinner'; actorId: string }
  | { type: 'nextRound'; actorId: string };

export type GameCommandType = GameCommand['type'];
