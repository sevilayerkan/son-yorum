export const SPECIAL_EFFECT_IDS = [
  'attack_two',
  'attack_four',
  'shield',
  'block',
  'edit',
  'dm',
  'trend',
  'keyboard',
  'pin',
  'shadow',
  'retweet',
  'unfollow',
  'hacked',
  'note',
  'verified',
  'reverse',
  'flood',
] as const;

export type SpecialEffectId = (typeof SPECIAL_EFFECT_IDS)[number];

export interface TweetDefinition {
  id: string;
  type: 'tweet';
  text: string;
  tags: string[];
}

export interface CommentDefinition {
  id: string;
  type: 'comment';
  text: string;
  tags: string[];
  copyCount?: number;
}

export interface SpecialDefinition {
  id: string;
  type: 'special';
  text: string;
  tags: string[];
  effectId: SpecialEffectId;
  copyCount: number;
}

export interface ContentCatalog {
  tweets: TweetDefinition[];
  comments: CommentDefinition[];
  specials: SpecialDefinition[];
}

export type PlayableCardKind = 'comment' | 'special';

export interface CardInstance {
  instanceId: string;
  contentId: string;
  kind: PlayableCardKind;
  effectId?: SpecialEffectId;
}

export interface TweetInstance {
  instanceId: string;
  contentId: string;
}

export type Phase = 'SPECIAL_TURNS' | 'COMMENT_SELECTION' | 'DISCUSSION' | 'ROUND_END' | 'FINISHED';

export type PlayerStatus = 'active' | 'finished';

export interface PlayerState {
  id: string;
  nickname: string;
  joinOrder: number;
  status: PlayerStatus;
  rank: number | null;
}

export interface TimerSettings {
  specialTurnMs: number | null;
  selectionMs: number | null;
  attackResponseMs: number | null;
  discussionMs: number | null;
}

export interface GameSettings {
  timers: TimerSettings;
}

export interface SpecialTurnState {
  roundStarterId: string;
  currentPlayerId: string | null;
  actedPlayerIds: string[];
}

export interface Selection {
  instanceIds: string[];
  locked: boolean;
  passed: boolean;
}

export interface RoundResult {
  winnerId: string | null;
}

export interface GameState {
  version: number;
  rngState: number;
  settings: GameSettings;
  ownerId: string;
  phase: Phase;
  phaseStartedAt: number;
  round: number;
  direction: 1 | -1;
  seatOrder: string[];
  players: Record<string, PlayerState>;
  cards: Record<string, CardInstance>;
  tweets: Record<string, TweetInstance>;
  hands: Record<string, string[]>;
  drawPile: string[];
  discardPile: string[];
  tweetDeck: string[];
  usedTweets: string[];
  currentTweetId: string | null;
  specialTurn: SpecialTurnState;
  voluntaryDrawUsedBy: string[];
  selections: Record<string, Selection>;
  table: Record<string, string[]>;
  lastRoundResult: RoundResult | null;
  rankings: string[];
}

export interface CommandContext {
  now: number;
}
