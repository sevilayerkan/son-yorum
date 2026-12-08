import type { DrawReason, GameEvent } from './events.js';
import { randomInt, shuffleInPlace } from './rng.js';
import type {
  CardInstance,
  GameState,
  MintTemplate,
  PlayableCardKind,
  SpecialEffectId,
} from './types.js';

const VIRAL_CAP = 2;

export function handOf(state: GameState, playerId: string): string[] {
  return state.hands[playerId] ?? [];
}

export function removeFromHand(
  state: GameState,
  playerId: string,
  instanceIds: readonly string[],
): void {
  const hand = state.hands[playerId];
  if (hand === undefined) return;
  state.hands[playerId] = hand.filter((id) => !instanceIds.includes(id));
}

export function discardCards(state: GameState, instanceIds: readonly string[]): void {
  if (instanceIds.length === 0) return;
  state.discardPile.push(...instanceIds);
}

export function reshuffleDiscardIntoDrawPile(state: GameState, events: GameEvent[]): void {
  if (state.discardPile.length === 0) return;
  const count = state.discardPile.length;
  state.drawPile.push(...state.discardPile);
  state.discardPile = [];
  shuffleInPlace(state, state.drawPile);
  events.push({ type: 'discardReshuffled', count });
}

function viralCount(state: GameState): number {
  return Object.values(state.cards).filter((card) => card.effectId === 'attack_four').length;
}

function takeFromPile(state: GameState, prefer: 'any' | PlayableCardKind): string | null {
  if (prefer === 'any') return state.drawPile.pop() ?? null;
  for (let index = state.drawPile.length - 1; index >= 0; index--) {
    const id = state.drawPile[index];
    if (id !== undefined && state.cards[id]?.kind === prefer) {
      state.drawPile.splice(index, 1);
      return id;
    }
  }
  return null;
}

function mint(
  state: GameState,
  prefer: 'any' | PlayableCardKind,
  events: GameEvent[],
): string | null {
  const viral = viralCount(state) >= VIRAL_CAP;
  const pool = state.mintPool.filter((template) => {
    if (prefer !== 'any' && template.kind !== prefer) return false;
    if (viral && template.effectId === 'attack_four') return false;
    return true;
  });
  if (pool.length === 0) return null;
  const template = pool[randomInt(state, pool.length)];
  if (template === undefined) return null;
  const instanceId = `card-m-${String(state.nextCardSerial++)}`;
  const card: CardInstance = {
    instanceId,
    contentId: template.contentId,
    kind: template.kind,
    ...(template.effectId === undefined ? {} : { effectId: template.effectId }),
  };
  state.cards[instanceId] = card;
  events.push({ type: 'cardsMinted', count: 1 });
  return instanceId;
}

/** Draws one card. `prefer` searches the pile, then the recycled discard, then mints. */
export function drawOne(
  state: GameState,
  prefer: 'any' | PlayableCardKind,
  events: GameEvent[],
): string | null {
  let card = takeFromPile(state, prefer);
  if (card === null) {
    reshuffleDiscardIntoDrawPile(state, events);
    card = takeFromPile(state, prefer);
  }
  if (card === null) card = mint(state, prefer, events);
  return card;
}

export function giveDrawn(
  state: GameState,
  playerId: string,
  prefer: 'any' | PlayableCardKind,
  reason: DrawReason,
  events: GameEvent[],
): string | null {
  const card = drawOne(state, prefer, events);
  if (card === null) return null;
  handOf(state, playerId).push(card);
  events.push({ type: 'cardsDrawn', playerId, count: 1, reason });
  return card;
}

export function giveDrawnCount(
  state: GameState,
  playerId: string,
  count: number,
  reason: DrawReason,
  events: GameEvent[],
): number {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (giveDrawn(state, playerId, 'any', reason, events) === null) break;
    drawn++;
  }
  return drawn;
}

export function openNextTweet(state: GameState, events: GameEvent[]): string {
  const previous = state.currentTweetId;
  if (state.tweetDeck.length === 0 && state.usedTweets.length > 0) {
    const count = state.usedTweets.length;
    state.tweetDeck = state.usedTweets;
    state.usedTweets = [];
    shuffleInPlace(state, state.tweetDeck);
    events.push({ type: 'tweetDeckReshuffled', count });
  }
  const tweetId = state.tweetDeck.pop() ?? previous;
  if (tweetId === null) throw new Error('Tweet deck is empty');
  if (previous !== null && previous !== tweetId) state.usedTweets.push(previous);
  state.currentTweetId = tweetId;
  return tweetId;
}

export function effectOf(state: GameState, instanceId: string): SpecialEffectId | null {
  return state.cards[instanceId]?.effectId ?? null;
}

export function isComment(state: GameState, instanceId: string): boolean {
  return state.cards[instanceId]?.kind === 'comment';
}

export function templatesFromCards(cards: Record<string, CardInstance>): MintTemplate[] {
  const seen = new Set<string>();
  const pool: MintTemplate[] = [];
  for (const card of Object.values(cards)) {
    if (seen.has(card.contentId)) continue;
    seen.add(card.contentId);
    pool.push({
      contentId: card.contentId,
      kind: card.kind,
      ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
    });
  }
  return pool;
}
