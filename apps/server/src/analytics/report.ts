/** Ranges are half-open and interpreted as UTC. `mode: 'all'` does not convert time zones. */
export interface AnalyticsFilter {
  from: Date | null;
  to: Date | null;
  mode: 'all' | 'multiplayer' | 'single';
}

export interface RoomReport {
  reportingTimezone: 'UTC';
  roomsCreated: number;
  multiplayerRooms: number;
  soloRooms: number;
  /** Point in time. The date range does not apply. The mode filter does. */
  current: {
    openRooms: number;
    waitingLobbies: number;
    ongoingGames: number;
    openFinishedRooms: number;
  };
  /**
   * Every multiplayer room in the creation cohort, including rooms that never started.
   * A peak of 1 stays in the average.
   */
  multiplayerRoomSize: RoomSizeStats;
  /**
   * Primary room-size KPI for a future dashboard.
   * Multiplayer rooms in the same creation cohort that started at least one game.
   */
  startedMultiplayerRoomSize: RoomSizeStats;
  /** Multiplayer games whose start falls in the range. Bots are not included. */
  averageHumansAtGameStart: number | null;
  /** Multiplayer rooms that started a game. Solo rooms are excluded. Pending rooms are excluded. */
  lobbyWaitMs: { average: number | null; median: number | null; rooms: number };
  /** Mean of games started, including rematches. Rooms that never started count as zero. */
  gamesPerRoom: number | null;
  /**
   * Multiplayer rooms created in the range. Solo rooms are not in this funnel.
   * Pending rooms stay in `created` and in `pendingLobbies`; they are not failed conversions.
   */
  funnel: {
    created: number;
    twoHumans: number;
    started: number;
    completed: number;
    rematch: number;
    pendingLobbies: number;
    closedWithoutStarting: number;
    /** started / created */
    createdToStarted: number | null;
    /** completed / started */
    startedToCompleted: number | null;
    /** rematch / completed */
    completedToRematch: number | null;
    /** Same formula as createdToStarted. This is room conversion, not game completion. */
    roomConversionRate: number | null;
    /**
     * closedWithoutStarting / (closedWithoutStarting + started).
     * Pending lobbies are not in the denominator.
     */
    lobbyAbandonmentRate: number | null;
  };
}

export interface RoomSizeStats {
  average: number | null;
  median: number | null;
  mostCommon: number | null;
  maximum: number | null;
  /** Keys "2" through "16". Size 1 is reported separately and is included in the average. */
  distribution: Record<string, number>;
  size1Rooms: number;
  rooms: number;
}

export interface TimerPreference {
  unlimited: number;
  values: { ms: number; games: number }[];
}

export interface GameReport {
  reportingTimezone: 'UTC';
  /**
   * Games are selected by `started_at`. Durations are wall-clock milliseconds and include
   * time the game was paused. Pause-excluded duration is not available.
   * Lobby wait is not included. Headline duration uses completed games only.
   */
  started: number;
  completed: number;
  abandoned: number;
  ongoing: number;
  multiplayer: number;
  soloGames: number;
  averageHumans: number | null;
  averageBots: number | null;
  startingPlayers: { average: number | null; median: number | null };
  peakPlayers: { average: number | null; median: number | null };
  durationMs: { average: number | null; median: number | null; games: number };
  abandonedDurationMs: { average: number | null; median: number | null; games: number };
  timeToFirstFinishMs: { average: number | null; median: number | null; games: number };
  rounds: { average: number | null; median: number | null; games: number };
  durationByStartingPlayers: {
    playerCount: number;
    games: number;
    averageDurationMs: number | null;
    medianDurationMs: number | null;
  }[];
  /** completed / (completed + abandoned). Ongoing games are excluded. */
  completionRate: number | null;
  /** abandoned / (completed + abandoned). Ongoing games are excluded. */
  abandonmentRate: number | null;
  /** Games in the start cohort whose ordinal is greater than 1. This count is not a rate. */
  rematchCount: number;
  /**
   * Completed games in the start cohort that have a later game in the same room.
   * The later game can start outside the date range.
   */
  completedFollowedByRematch: number;
  /**
   * completedFollowedByRematch / completed.
   * The result is at most 1. It is null when the cohort has no completed game.
   * Room-level rematch conversion stays on the room report.
   */
  rematchRate: number | null;
  /** One count per solo room created in the range, so a rematch is not a second preference. */
  soloPreferences: {
    rooms: number;
    averageBots: number | null;
    difficulty: { easy: number; normal: number; hard: number; unset: number };
    speed: { fast: number; normal: number; slow: number; unset: number };
  };
  timers: { turn: TimerPreference; reaction: TimerPreference; evaluation: TimerPreference };
}

export interface CardReport {
  reportingTimezone: 'UTC';
  /** Denominator for play and acquisition rates. Not a count of distinct players. */
  startedGames: number;
  specials: {
    effectId: string;
    actorKind: 'human' | 'bot';
    rawPlays: number;
    effectivePlays: number;
    dealt: number;
    drawn: number;
    /** rawPlays / startedGames */
    rawPerStartedGame: number | null;
    /** effectivePlays / startedGames */
    effectivePerStartedGame: number | null;
    /** (dealt + drawn) / startedGames. Card copies, not players who saw the effect. */
    acquiredPerStartedGame: number | null;
  }[];
  comments: {
    evaluatedSubmissions: number;
    catalogComments: number;
    customSubmissions: number;
    wins: number;
    catalogWins: number;
    customWins: number;
    /** wins / evaluatedSubmissions */
    winRate: number | null;
    human: { evaluated: number; catalog: number; custom: number };
    bot: { evaluated: number; catalog: number; custom: number };
  };
  winsByContent: {
    contentId: string | null;
    custom: boolean;
    flood: boolean;
    actorKind: 'human' | 'bot';
    wins: number;
  }[];
  tweets: {
    presentations: number;
    replacements: number;
    /** replacements / presentations */
    replacementRate: number | null;
  };
  attacks: {
    resolvedChains: number;
    chainLengthSum: number;
    /** chainLengthSum / resolvedChains */
    averageChainLength: number | null;
    penaltySum: number;
    accepted: number;
    /** penaltySum / accepted. Shielded chains contribute no penalty. */
    averagePenalty: number | null;
    shieldUses: number;
    shieldCancellations: number;
  };
  sonYorum: {
    opportunities: number;
    calls: number;
    missed: number;
    penalties: number;
    /** calls / opportunities */
    callRate: number | null;
    /** missed / opportunities. A finish that skips the call is not a miss. */
    missRate: number | null;
    /** penalties / missed */
    penaltyRate: number | null;
    human: { opportunities: number; calls: number; missed: number; penalties: number };
    bot: { opportunities: number; calls: number; missed: number; penalties: number };
  };
  flood: {
    submissions: number;
    wins: number;
    /** wins / submissions */
    winRate: number | null;
  };
  keyboard: { human: number; bot: number };
}
