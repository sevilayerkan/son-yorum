import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import { templatesFromCards } from './deck.js';
import { beginTweet, syncWait } from './flow.js';
import {
  CAPS_ONLY_MIN,
  INITIAL_COMMENTS,
  INITIAL_SPECIALS,
  STARTING_COMMENTS_MAX,
  STARTING_COMMENTS_MIN,
  MATCH_DECK_COMMENTS,
  MAX_PLAYERS,
  MIN_PLAYERS,
} from './limits.js';
import { normalizeSeed, randomInt, shuffleInPlace } from './rng.js';
import {
  SPECIAL_EFFECT_IDS,
  type CardInstance,
  type CommandContext,
  type CommentDefinition,
  type ContentCatalog,
  type EvaluationMode,
  type GameSettings,
  type GameState,
  type PlayerState,
  type TimerSettings,
  type TweetInstance,
} from './types.js';

export {
  CAPS_ONLY_MIN,
  INITIAL_COMMENTS,
  INITIAL_SPECIALS,
  MATCH_DECK_COMMENTS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  STARTING_COMMENTS_MAX,
  STARTING_COMMENTS_MIN,
};

export interface NewPlayer {
  id: string;
  nickname: string;
}

export interface CreateGameInput {
  players: NewPlayer[];
  ownerId: string;
  catalog: ContentCatalog;
  seed: number;
  timers?: Partial<TimerSettings>;
  /** Defaults to multiplayer. Single-player uses `humanId` or the owner as the human. */
  matchMode?: 'multiplayer' | 'single';
  humanId?: string;
  /** Defaults to host selection. Voting needs a multiplayer match of at least three players. */
  evaluationMode?: EvaluationMode;
  /** Comments dealt to each player, and to late joiners. Defaults to five. */
  startingComments?: number;
  /** Uses only picture comments and repeats them to fill the match deck. */
  capsOnly?: boolean;
}

/** Fewest players a voting match may start with. */
export const MIN_VOTERS = 3;

export type CreateGameResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };

const DEFAULT_TIMERS: TimerSettings = {
  normalTurnMs: null,
  reactionMs: null,
  evaluationMs: null,
  voteMs: null,
};

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function hasType(definition: { type: string }, expected: string): boolean {
  return definition.type === expected;
}

export function validateCatalog(catalog: ContentCatalog): string | null {
  const ids = new Set<string>();
  const all = [...catalog.tweets, ...catalog.comments, ...catalog.specials];
  for (const definition of all) {
    if (typeof definition.id !== 'string' || definition.id.length === 0) return 'Missing id';
    if (ids.has(definition.id)) return `Duplicate content id: ${definition.id}`;
    ids.add(definition.id);
    if (typeof definition.text !== 'string' || definition.text.trim().length === 0) {
      return `Empty text: ${definition.id}`;
    }
  }
  if (catalog.tweets.some((tweet) => !hasType(tweet, 'tweet'))) return 'Invalid tweet type';
  for (const comment of catalog.comments) {
    if (!hasType(comment, 'comment')) return `Invalid comment type: ${comment.id}`;
    if (comment.copyCount !== undefined && !isPositiveInteger(comment.copyCount)) {
      return `Invalid copyCount: ${comment.id}`;
    }
  }
  for (const special of catalog.specials) {
    if (!hasType(special, 'special')) return `Invalid special type: ${special.id}`;
    if (!SPECIAL_EFFECT_IDS.includes(special.effectId)) return `Unknown effectId: ${special.id}`;
    if (!isPositiveInteger(special.copyCount)) return `Invalid copyCount: ${special.id}`;
  }
  if (catalog.tweets.length === 0) return 'At least one tweet is required';
  return null;
}

function buildInstances(catalog: ContentCatalog): {
  cards: Record<string, CardInstance>;
  commentIds: string[];
  specialIds: string[];
  tweets: Record<string, TweetInstance>;
  tweetIds: string[];
} {
  const cards: Record<string, CardInstance> = {};
  const commentIds: string[] = [];
  const specialIds: string[] = [];
  let counter = 0;
  const nextCardId = (): string => `card-${String(++counter)}`;
  for (const comment of catalog.comments) {
    for (let copy = 0; copy < (comment.copyCount ?? 1); copy++) {
      const instanceId = nextCardId();
      cards[instanceId] = { instanceId, contentId: comment.id, kind: 'comment' };
      commentIds.push(instanceId);
    }
  }
  for (const special of catalog.specials) {
    for (let copy = 0; copy < special.copyCount; copy++) {
      const instanceId = nextCardId();
      cards[instanceId] = {
        instanceId,
        contentId: special.id,
        kind: 'special',
        effectId: special.effectId,
      };
      specialIds.push(instanceId);
    }
  }
  const tweets: Record<string, TweetInstance> = {};
  const tweetIds = catalog.tweets.map((tweet, index) => {
    const instanceId = `tweet-${String(index + 1)}`;
    tweets[instanceId] = { instanceId, contentId: tweet.id };
    return instanceId;
  });
  return { cards, commentIds, specialIds, tweets, tweetIds };
}

/** Picks the match's comments. A catalog at or below the match size is used whole. */
function sampleMatchComments(
  holder: { rngState: number },
  comments: readonly CommentDefinition[],
): CommentDefinition[] {
  if (comments.length <= MATCH_DECK_COMMENTS) return [...comments];
  const order = comments.map((_, index) => index);
  shuffleInPlace(holder, order);
  const selected: CommentDefinition[] = [];
  for (const index of order.slice(0, MATCH_DECK_COMMENTS)) {
    const comment = comments[index];
    if (comment !== undefined) selected.push(comment);
  }
  return selected;
}

/** Comments that can fill a caps-only match. */
export function capsComments(catalog: ContentCatalog): CommentDefinition[] {
  return catalog.comments.filter((comment) => comment.image !== undefined);
}

/** Spreads the match's comment cards over the pictures as evenly as possible. */
function repeatCaps(
  holder: { rngState: number },
  caps: readonly CommentDefinition[],
): CommentDefinition[] {
  const picked = [...caps];
  shuffleInPlace(holder, picked);
  const used = picked.slice(0, MATCH_DECK_COMMENTS);
  const copies = Math.floor(MATCH_DECK_COMMENTS / used.length);
  const extra = MATCH_DECK_COMMENTS % used.length;
  return used.map((comment, index) => ({
    ...comment,
    copyCount: copies + (index < extra ? 1 : 0),
  }));
}

/** Takes the top comments, skipping a text or picture the hand already has while others remain. */
function dealComments(
  cards: Record<string, CardInstance>,
  pile: string[],
  count: number,
): string[] {
  const dealt: string[] = [];
  const seen = new Set<string | undefined>();
  while (dealt.length < count && pile.length > 0) {
    const fresh = pile.findIndex((id) => !seen.has(cards[id]?.contentId));
    const [id] = pile.splice(Math.max(fresh, 0), 1);
    if (id === undefined) break;
    seen.add(cards[id]?.contentId);
    dealt.push(id);
  }
  return dealt;
}

export function createGame(input: CreateGameInput, context: CommandContext): CreateGameResult {
  const { players, ownerId, catalog } = input;
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    return {
      ok: false,
      error: engineError(
        'INVALID_PLAYER_COUNT',
        `Player count must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}`,
      ),
    };
  }
  const playerIds = players.map((player) => player.id);
  if (new Set(playerIds).size !== playerIds.length || playerIds.some((id) => id.length === 0)) {
    return { ok: false, error: engineError('INVALID_PLAYERS', 'Player ids must be unique') };
  }
  if (!playerIds.includes(ownerId)) {
    return { ok: false, error: engineError('INVALID_PLAYERS', 'Owner must be a player') };
  }
  const matchMode = input.matchMode === 'single' ? 'single' : 'multiplayer';
  const humanId = matchMode === 'single' ? (input.humanId ?? ownerId) : null;
  if (humanId !== null && !playerIds.includes(humanId)) {
    return { ok: false, error: engineError('INVALID_PLAYERS', 'Human must be a player') };
  }
  const evaluationMode: EvaluationMode = input.evaluationMode === 'vote' ? 'vote' : 'host';
  if (evaluationMode === 'vote' && (matchMode !== 'multiplayer' || players.length < MIN_VOTERS)) {
    return {
      ok: false,
      error: engineError('NOT_ENOUGH_VOTERS', `Voting needs ${String(MIN_VOTERS)} players`),
    };
  }
  const startingComments = input.startingComments ?? INITIAL_COMMENTS;
  if (
    !Number.isInteger(startingComments) ||
    startingComments < STARTING_COMMENTS_MIN ||
    startingComments > STARTING_COMMENTS_MAX
  ) {
    return {
      ok: false,
      error: engineError(
        'INVALID_SETTINGS',
        `Starting comments must be between ${String(STARTING_COMMENTS_MIN)} and ${String(STARTING_COMMENTS_MAX)}`,
      ),
    };
  }
  const catalogError = validateCatalog(catalog);
  if (catalogError !== null)
    return { ok: false, error: engineError('INVALID_CONTENT', catalogError) };

  const caps = input.capsOnly === true ? capsComments(catalog) : null;
  if (caps !== null && caps.length < CAPS_ONLY_MIN) {
    return { ok: false, error: engineError('INSUFFICIENT_CONTENT', 'Not enough pictures') };
  }

  const rng = { rngState: normalizeSeed(input.seed) };
  const comments =
    caps === null ? sampleMatchComments(rng, catalog.comments) : repeatCaps(rng, caps);
  const { cards, commentIds, specialIds, tweets, tweetIds } = buildInstances({
    ...catalog,
    comments,
  });
  if (
    commentIds.length < players.length * startingComments ||
    specialIds.length < players.length * INITIAL_SPECIALS
  ) {
    return { ok: false, error: engineError('INSUFFICIENT_CONTENT', 'Not enough cards to deal') };
  }

  const settings: GameSettings = {
    timers: { ...DEFAULT_TIMERS, ...input.timers },
    evaluationMode,
    startingComments,
  };
  const playerStates: Record<string, PlayerState> = {};
  const hands: Record<string, string[]> = {};
  players.forEach((player, index) => {
    playerStates[player.id] = {
      id: player.id,
      nickname: player.nickname,
      joinOrder: index,
      status: 'active',
      rank: null,
      placement: null,
    };
    hands[player.id] = [];
  });

  const state: GameState = {
    version: 0,
    rngState: rng.rngState,
    settings,
    ownerId,
    matchMode,
    humanId,
    phase: 'TURN',
    phaseSeq: 0,
    phaseStartedAt: context.now,
    round: 0,
    direction: 1,
    seatOrder: playerIds,
    players: playerStates,
    cards,
    tweets,
    hands,
    drawPile: [],
    discardPile: [],
    tweetDeck: tweetIds,
    usedTweets: [],
    currentTweetId: null,
    turnPlayerId: null,
    submissions: {},
    excused: [],
    lapsedIds: [],
    blocks: [],
    shadowBanned: [],
    verified: [],
    retweetMemory: null,
    lastPlayedEffect: null,
    pendingAttack: null,
    attackStartedAt: null,
    choice: null,
    choiceWindowStartedAt: null,
    keyboard: null,
    keyboardWindowStartedAt: null,
    drawDecision: null,
    drawnCardId: null,
    pin: null,
    sonYorum: {},
    revealed: false,
    lastRoundResult: null,
    vote: null,
    lastVote: null,
    rankings: [],
    pendingJoins: [],
    leftPlayerIds: [],
    turnStartedAt: context.now,
    turnFrozenMs: null,
    awaitKey: '',
    awaitStartedAt: context.now,
    mintPool: templatesFromCards(cards),
    nextCardSerial: Object.keys(cards).length + 1,
  };

  shuffleInPlace(state, commentIds);
  shuffleInPlace(state, specialIds);
  for (const playerId of playerIds) {
    const hand = hands[playerId] ?? [];
    hand.push(...dealComments(cards, commentIds, startingComments));
    hand.push(...specialIds.splice(0, INITIAL_SPECIALS));
  }
  state.drawPile = [...commentIds, ...specialIds];
  shuffleInPlace(state, state.drawPile);
  shuffleInPlace(state, state.tweetDeck);

  const starter = playerIds[randomInt(state, playerIds.length)];
  if (starter === undefined) throw new Error('No players');
  const events: GameEvent[] = [{ type: 'gameStarted', playerIds: [...playerIds] }];
  beginTweet(state, starter, context, events);
  syncWait(state, context.now);
  state.version = 1;
  return { ok: true, state, events };
}
