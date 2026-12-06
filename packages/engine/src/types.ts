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

export type Phase =
  | 'SPECIAL_TURNS'
  | 'COMMENT_SELECTION'
  | 'NOTE_WINDOW'
  | 'DISCUSSION'
  | 'RESOLUTION'
  | 'ROUND_END'
  | 'FINISHED';

export type PlayerStatus = 'active' | 'finished' | 'left';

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

/** Round participation state; only the community note window uses currentPlayerId sequentially. */
export interface TurnState {
  currentPlayerId: string | null;
  actedPlayerIds: string[];
}

export type StatusEffectType = 'blocked' | 'shadowBanned' | 'verified';

export interface StatusEffect {
  type: StatusEffectType;
  playerId: string;
  /** The round in which the effect applies. */
  round: number;
}

export interface PendingAttack {
  initiatorId: string;
  targetId: string;
  total: number;
  /** Cards played in the chain; discarded when the chain resolves. */
  cardIds: string[];
}

export interface KeyboardDraft {
  instanceId: string;
  text: string;
}

export interface Selection {
  commentIds: string[];
  keyboard: KeyboardDraft | null;
  floodId: string | null;
  pinId: string | null;
  locked: boolean;
  passed: boolean;
}

/** A revealed contest entry. All its cards have left the hand and wait for resolution. */
export interface TableEntry {
  commentIds: string[];
  keyboardText: string | null;
  /** Keyboard, flood and pin cards; consumed whatever the result. */
  specialIds: string[];
  flood: boolean;
  pinned: boolean;
}

export interface NoteReselect {
  playedById: string;
  targetId: string;
  /** Comment instance being replaced, or null when replacing a keyboard comment. */
  replaceId: string | null;
}

export type LastCallStatus = 'pending' | 'called' | 'expired';

export interface LastCallRecord {
  status: LastCallStatus;
  openedPhaseSeq: number;
}

export interface RoundResult {
  winnerId: string | null;
}

export interface PendingJoin {
  id: string;
  nickname: string;
}

/** What the game is waiting for; drives timers and automatic actions. */
export type AwaitKind =
  | 'specialTurn'
  | 'attack'
  | 'selection'
  | 'noteTurn'
  | 'noteReselect'
  | 'discussion'
  | 'pin'
  | 'nextRound';

export interface GameState {
  version: number;
  rngState: number;
  settings: GameSettings;
  ownerId: string;
  phase: Phase;
  phaseSeq: number;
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
  roundStarterId: string;
  turn: TurnState;
  voluntaryDrawUsedBy: string[];
  activeCardUsedBy: string[];
  /** Effect of the last special card played this round, as Retweet sees it. */
  lastEffect: SpecialEffectId | null;
  statuses: StatusEffect[];
  pendingAttack: PendingAttack | null;
  selections: Record<string, Selection>;
  table: Record<string, TableEntry>;
  noteReselect: NoteReselect | null;
  pendingPinPlayerId: string | null;
  lastCalls: Record<string, LastCallRecord>;
  lastRoundResult: RoundResult | null;
  rankings: string[];
  /** Approved late joiners who enter at the start of the next round. */
  pendingJoins: PendingJoin[];
  /** Players who left the game, in leaving order; ranked last when the game ends. */
  leftPlayerIds: string[];
  awaitKey: string;
  awaitStartedAt: number;
}

export interface CommandContext {
  now: number;
}
