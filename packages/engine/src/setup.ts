import { engineError, type EngineError } from './errors.js';
import type { GameEvent } from './events.js';
import { refreshAwait } from './lifecycle.js';
import { INITIAL_COMMENTS, INITIAL_SPECIALS, MAX_PLAYERS, MIN_PLAYERS } from './limits.js';
import { normalizeSeed, shuffleInPlace } from './rng.js';
import { startRound } from './round.js';
import {
  SPECIAL_EFFECT_IDS,
  type CardInstance,
  type CommandContext,
  type ContentCatalog,
  type GameSettings,
  type GameState,
  type PlayerState,
  type TimerSettings,
  type TweetInstance,
} from './types.js';

export { INITIAL_COMMENTS, INITIAL_SPECIALS, MAX_PLAYERS, MIN_PLAYERS };

export interface NewPlayer {
  id: string;
  nickname: string;
}

export interface CreateGameInput {
  /** Players in join order. */
  players: NewPlayer[];
  ownerId: string;
  catalog: ContentCatalog;
  seed: number;
  timers?: Partial<TimerSettings>;
}

export type CreateGameResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };

const DEFAULT_TIMERS: TimerSettings = {
  specialTurnMs: null,
  selectionMs: null,
  attackResponseMs: null,
  discussionMs: null,
};

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Catalog data comes from JSON at runtime, so its `type` is checked as a plain string. */
function hasType(definition: { type: string }, expected: string): boolean {
  return definition.type === expected;
}

/** Returns a description of the first problem in the catalog, or null when it is valid. */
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
    if (!SPECIAL_EFFECT_IDS.includes(special.effectId)) {
      return `Unknown effectId: ${special.id}`;
    }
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
  const catalogError = validateCatalog(catalog);
  if (catalogError !== null) {
    return { ok: false, error: engineError('INVALID_CONTENT', catalogError) };
  }

  const { cards, commentIds, specialIds, tweets, tweetIds } = buildInstances(catalog);
  if (
    commentIds.length < players.length * INITIAL_COMMENTS ||
    specialIds.length < players.length * INITIAL_SPECIALS
  ) {
    return {
      ok: false,
      error: engineError('INSUFFICIENT_CONTENT', 'Not enough cards to deal'),
    };
  }

  const settings: GameSettings = { timers: { ...DEFAULT_TIMERS, ...input.timers } };
  const playerStates: Record<string, PlayerState> = {};
  const hands: Record<string, string[]> = {};
  players.forEach((player, index) => {
    playerStates[player.id] = {
      id: player.id,
      nickname: player.nickname,
      joinOrder: index,
      status: 'active',
      rank: null,
    };
    hands[player.id] = [];
  });

  const state: GameState = {
    version: 0,
    rngState: normalizeSeed(input.seed),
    settings,
    ownerId,
    phase: 'SPECIAL_TURNS',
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
    roundStarterId: ownerId,
    turn: { currentPlayerId: null, actedPlayerIds: [] },
    voluntaryDrawUsedBy: [],
    activeCardUsedBy: [],
    lastEffect: null,
    statuses: [],
    pendingAttack: null,
    selections: {},
    table: {},
    noteReselect: null,
    pendingPinPlayerId: null,
    lastCalls: {},
    lastRoundResult: null,
    rankings: [],
    pendingJoins: [],
    leftPlayerIds: [],
    awaitKey: '',
    awaitStartedAt: context.now,
  };

  shuffleInPlace(state, commentIds);
  shuffleInPlace(state, specialIds);
  for (const playerId of playerIds) {
    const hand = hands[playerId] ?? [];
    hand.push(...commentIds.splice(0, INITIAL_COMMENTS));
    hand.push(...specialIds.splice(0, INITIAL_SPECIALS));
  }
  state.drawPile = [...commentIds, ...specialIds];
  shuffleInPlace(state, state.drawPile);
  shuffleInPlace(state, state.tweetDeck);

  const events: GameEvent[] = [{ type: 'gameStarted', playerIds: [...playerIds] }];
  const firstStarter = playerIds[0];
  if (firstStarter === undefined) throw new Error('No players');
  startRound(state, firstStarter, context, events);
  refreshAwait(state, context.now);
  state.version = 1;
  return { ok: true, state, events };
}
