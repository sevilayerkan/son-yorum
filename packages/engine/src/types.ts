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
  /** Picture file in the web app's `media` folder. The tweet then shows as a photo post. */
  image?: string;
  /** Short clip in the `media` folder. The tweet then shows as a video post, `image` is its cover. */
  video?: string;
  /** What the picture or clip shows, for screen readers. Needed with `image` or `video`. */
  imageAlt?: string;
}

export interface CommentDefinition {
  id: string;
  type: 'comment';
  text: string;
  tags: string[];
  /** Caps file in the web app's `media` folder. It fills the card, and `text` describes it. */
  image?: string;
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

export type Phase = 'TURN' | 'EVALUATION' | 'PIN_BONUS' | 'FINISHED';

export type PlayerStatus = 'active' | 'finished' | 'left';

/** `cards` means the place came from the cards still held, not from emptying the hand. */
export type PlacementBasis = 'finish' | 'cards';

export interface PlayerState {
  id: string;
  nickname: string;
  joinOrder: number;
  status: PlayerStatus;
  rank: number | null;
  /** Absent on older snapshots. A rank without this field is a natural finish. */
  placement?: PlacementBasis | null;
}

export interface TimerSettings {
  normalTurnMs: number | null;
  reactionMs: number | null;
  evaluationMs: number | null;
  /** Voting stage clock. Absent on older snapshots, which means unlimited. */
  voteMs?: number | null | undefined;
}

/** `host` is the default. Absent on older snapshots, which means `host`. */
export type EvaluationMode = 'host' | 'vote';

export interface GameSettings {
  timers: TimerSettings;
  evaluationMode?: EvaluationMode;
  /** Comments in a starting hand. Absent on older snapshots, which means the default. */
  startingComments?: number;
}

export type StatusEffectType = 'blocked' | 'shadowBanned' | 'verified';

export type AttackEffect = 'attack_two' | 'attack_four';

export interface PendingAttack {
  initiatorId: string;
  targetId: string;
  total: number;
  cardIds: string[];
  resumeAfterId: string;
  latestAttack: AttackEffect;
}

/** A comment locked outside the hand. Support cards are already spent. */
export interface Submission {
  commentIds: string[];
  keyboardText: string | null;
  supportIds: string[];
  flood: boolean;
  pinned: boolean;
}

export type ChoiceKind = 'target' | 'edit' | 'unfollow' | 'flood' | 'pin';

/** A selection that has not been confirmed. The card is still in the hand. */
export interface OpenChoice {
  playerId: string;
  instanceId: string;
  effect: SpecialEffectId;
  viaRetweet: boolean;
  kind: ChoiceKind;
}

export interface KeyboardDraft {
  playerId: string;
  instanceId: string;
  viaRetweet: boolean;
  text: string;
}

export interface DrawDecision {
  playerId: string;
  instanceId: string;
  startedAt: number;
}

export interface PinBonus {
  playerId: string;
  startedAt: number;
}

export type SonYorumStatus = 'grace' | 'reportable' | 'called';

export interface SonYorumIncident {
  status: SonYorumStatus;
  openedAt: number;
  graceUntil: number;
}

export interface MintTemplate {
  contentId: string;
  kind: PlayableCardKind;
  effectId?: SpecialEffectId;
}

export interface RoundResult {
  winnerId: string;
  commentInstanceId: string;
}

/**
 * `voting` collects secret ballots. `tieBreak` lets the host pick among `tiedIds`.
 * `hostPick` is the zero-vote fallback, where the host picks any revealed comment.
 */
export type VoteStage = 'voting' | 'tieBreak' | 'hostPick';

export interface VoteRound {
  round: number;
  stage: VoteStage;
  /** Clock origin of the current stage. */
  stageStartedAt: number;
  /** Voter id to comment instance id. Never sent to a client. */
  ballots: Record<string, string>;
  /** Tied candidates in display order. Empty outside `tieBreak`. */
  tiedIds: string[];
}

export interface VoteTallyEntry {
  instanceId: string;
  ownerId: string;
  votes: number;
}

/** Per-comment totals of the latest closed vote. Individual choices are never kept here. */
export interface VoteResult {
  round: number;
  closedBy: 'allVoted' | 'timeout';
  tally: VoteTallyEntry[];
}

export interface PendingJoin {
  id: string;
  nickname: string;
  joinOrder: number;
}

export type AwaitKind =
  | 'turn'
  | 'drawDecision'
  | 'choice'
  | 'keyboard'
  | 'attack'
  | 'evaluation'
  | 'vote'
  | 'pin'
  | 'sonYorum';

export type MatchMode = 'multiplayer' | 'single';

export interface GameState {
  version: number;
  rngState: number;
  settings: GameSettings;
  ownerId: string;
  /**
   * Absent on older snapshots, which stay multiplayer.
   * Single-player ends when `humanId` legally empties their hand.
   */
  matchMode?: MatchMode;
  /** The human jury in a single-player match. Null in multiplayer. */
  humanId?: string | null;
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
  turnPlayerId: string | null;
  submissions: Record<string, Submission>;
  /** Active players whose missing comment no longer blocks this tweet. */
  excused: string[];
  /** Disconnect grace already applied. A later reconnect clears this. */
  lapsedIds: string[];
  /** One upcoming normal-turn skip per id. Not cleared by a new tweet. */
  blocks: string[];
  shadowBanned: string[];
  verified: string[];
  /** Last successfully resolved original effect. Never `retweet` or `shield`. */
  retweetMemory: SpecialEffectId | null;
  /** Most recently spent special, for the table animation. */
  lastPlayedEffect: SpecialEffectId | null;
  pendingAttack: PendingAttack | null;
  attackStartedAt: number | null;
  choice: OpenChoice | null;
  /** Set the first time a 15s selection opens this turn. Reopening does not move it. */
  choiceWindowStartedAt: number | null;
  keyboard: KeyboardDraft | null;
  keyboardWindowStartedAt: number | null;
  drawDecision: DrawDecision | null;
  /** Set once a voluntary draw has happened this turn, even if the decision was cancelled. */
  drawnCardId: string | null;
  pin: PinBonus | null;
  sonYorum: Record<string, SonYorumIncident>;
  revealed: boolean;
  lastRoundResult: RoundResult | null;
  /** Absent on older snapshots. Non-null only during EVALUATION of a voting match. */
  vote?: VoteRound | null;
  /** Absent on older snapshots. Totals of the latest closed vote, shown until the next reveal. */
  lastVote?: VoteResult | null;
  rankings: string[];
  pendingJoins: PendingJoin[];
  leftPlayerIds: string[];
  turnStartedAt: number;
  /** Remaining normal-turn milliseconds frozen while a selection clock runs. */
  turnFrozenMs: number | null;
  awaitKey: string;
  awaitStartedAt: number;
  mintPool: MintTemplate[];
  nextCardSerial: number;
}

export interface CommandContext {
  now: number;
  /** When omitted, every seated player counts as connected. The server always passes the live set. */
  connectedIds?: ReadonlySet<string>;
  /**
   * Human room members who may vote. When omitted, every seated player counts.
   * The server passes members with the player role who are not bots.
   */
  voterIds?: ReadonlySet<string>;
}
