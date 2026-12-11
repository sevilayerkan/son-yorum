export type AdminMode = 'all' | 'multiplayer' | 'single';

export class AdminError extends Error {
  constructor(readonly status: number) {
    super('admin');
  }
}

export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('accept', 'application/json');
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers,
  });
  if (!response.ok) throw new AdminError(response.status);
  return (await response.json()) as T;
}

export interface SessionBody {
  authenticated: boolean;
  expiresAt: number;
  csrfToken: string;
}

export interface OverviewBody {
  reportingTimezone: 'UTC';
  live: {
    connectedHumanPlayers: number;
    activeRooms: number;
    pausedRooms: number;
    waitingLobbies: number;
    followsDateFilter: boolean;
    resetsOnRestart: boolean;
  };
  games: {
    started: number;
    completed: number;
    abandoned: number;
    ongoing: number;
    multiplayer: number;
    soloGames: number;
  };
  activity: { day: string; started: number; completed: number; abandoned: number }[];
  external: {
    googleAnalytics: string;
    cloudflare: string;
    combinedVisitorTotal: null;
  };
}

export interface SizeBody {
  average: number | null;
  median: number | null;
  mostCommon: number | null;
  maximum: number | null;
  distribution: Record<string, number>;
  size1Rooms: number;
  rooms: number;
}

export interface RoomBody {
  reportingTimezone: 'UTC';
  roomsCreated: number;
  multiplayerRooms: number;
  soloRooms: number;
  primaryRoomSize: SizeBody;
  allCreatedRoomSize: SizeBody;
  neverStartedRooms: number;
  averageHumansAtGameStart: number | null;
  lobbyWaitMs: { average: number | null; median: number | null; rooms: number };
  gamesPerRoom: number | null;
  funnel: {
    created: number;
    twoHumans: number;
    started: number;
    completed: number;
    rematch: number;
    pendingLobbies: number;
    closedWithoutStarting: number;
    createdToStarted: number | null;
    startedToCompleted: number | null;
    completedToRematch: number | null;
    roomConversionRate: number | null;
    lobbyAbandonmentRate: number | null;
  };
}

export interface GameBody {
  reportingTimezone: 'UTC';
  started: number;
  completed: number;
  abandoned: number;
  ongoing: number;
  durationMs: { average: number | null; median: number | null; games: number };
  durationIncludesPausedTime: boolean;
  pauseExcludedDurationAvailable: boolean;
  timeToFirstFinishMs: { average: number | null; median: number | null; games: number };
  rounds: { average: number | null; median: number | null; games: number };
  completionRate: number | null;
  abandonmentRate: number | null;
  rematchCount: number;
  rematchRate: number | null;
  durationByStartingPlayers: {
    playerCount: number;
    games: number;
    averageDurationMs: number | null;
    medianDurationMs: number | null;
  }[];
  soloPreferences: {
    rooms: number;
    averageBots: number | null;
    difficulty: { easy: number; normal: number; hard: number; unset: number };
    speed: { fast: number; normal: number; slow: number; unset: number };
  };
  timers: {
    turn: TimerBody;
    reaction: TimerBody;
    evaluation: TimerBody;
  };
}

export interface TimerBody {
  unlimited: number;
  values: { ms: number; games: number }[];
}

export interface CardBody {
  startedGames: number;
  specials: {
    effectId: string;
    actorKind: 'human' | 'bot';
    rawPlays: number;
    effectivePlays: number;
    dealt: number;
    drawn: number;
    rawPerStartedGame: number | null;
    effectivePerStartedGame: number | null;
    acquiredPerStartedGame: number | null;
  }[];
  comments: {
    evaluatedSubmissions: number;
    catalogComments: number;
    wins: number;
    winRate: number | null;
    human: { evaluated: number; catalog: number; custom: number };
    bot: { evaluated: number; catalog: number; custom: number };
  };
  wins: {
    custom: boolean;
    flood: boolean;
    actorKind: 'human' | 'bot';
    wins: number;
    text: string | null;
    contentId: string | null;
  }[];
  commentSubmissionRanking: null;
  presentedTweets: { contentId: string; presentations: number; text: string | null }[];
  tweetReplacementRanking: null;
  tweets: { presentations: number; replacements: number; replacementRate: number | null };
  attacks: {
    resolvedChains: number;
    averageChainLength: number | null;
    averagePenalty: number | null;
    shieldUses: number;
    shieldCancellations: number;
  };
  sonYorum: {
    opportunities: number;
    calls: number;
    missed: number;
    penalties: number;
    callRate: number | null;
    missRate: number | null;
    penaltyRate: number | null;
    human: { opportunities: number; calls: number; missed: number; penalties: number };
    bot: { opportunities: number; calls: number; missed: number; penalties: number };
  };
  flood: { submissions: number; wins: number; winRate: number | null };
  keyboard: { human: number; bot: number };
}

export interface SystemBody {
  resetsOnRestart: boolean;
  followsDateFilter: boolean;
  processCpuIsHostCpu: boolean;
  serviceAvailabilityAvailable: boolean;
  serviceAvailabilityPercent: null;
  hostCpuPercent: null;
  processUptimeSeconds: number;
  processCpuPercentOfOneCore: number | null;
  processMemory: { rssBytes: number; heapUsedBytes: number };
  pool: { max: number; total: number; idle: number; waiting: number; utilization: number | null };
  sockets: number;
  connectedHumanPlayers: number;
  reconnects: { attempts: number; successes: number; failures: number };
  unexpectedDisconnects: number;
  commands: { accepted: number; rejected: number };
  internalErrors: number;
  latency: { p50Ms: number | null; p95Ms: number | null; p99Ms: number | null };
}

export interface FeedbackBody {
  total: number;
  items: {
    id: string;
    category: string;
    email: string | null;
    message: string;
    createdAt: string;
  }[];
}
