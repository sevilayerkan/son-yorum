import type { DrawReason, GameEvent } from './events.js';
import { shuffleInPlace } from './rng.js';
import type { GameState } from './types.js';

export function availableDrawCount(state: GameState): number {
  return state.drawPile.length + state.discardPile.length;
}

export function reshuffleDiscardIntoDrawPile(state: GameState, events: GameEvent[]): void {
  if (state.discardPile.length === 0) return;
  const count = state.discardPile.length;
  state.drawPile.push(...state.discardPile);
  state.discardPile = [];
  shuffleInPlace(state, state.drawPile);
  events.push({ type: 'discardReshuffled', count });
}

/**
 * Draws up to `count` cards into the player's hand, reshuffling the discard pile when the draw
 * pile runs out. A shortfall is not carried as debt; it is reported via `drawShortfall`.
 */
export function drawCards(
  state: GameState,
  playerId: string,
  count: number,
  reason: DrawReason,
  events: GameEvent[],
): number {
  const hand = state.hands[playerId];
  if (hand === undefined || count <= 0) return 0;
  let drawn = 0;
  while (drawn < count) {
    if (state.drawPile.length === 0) reshuffleDiscardIntoDrawPile(state, events);
    const card = state.drawPile.pop();
    if (card === undefined) break;
    hand.push(card);
    drawn++;
  }
  if (drawn > 0) events.push({ type: 'cardsDrawn', playerId, count: drawn, reason });
  if (drawn < count) events.push({ type: 'drawShortfall', playerId, requested: count, drawn });
  return drawn;
}

export function discardCards(state: GameState, instanceIds: readonly string[]): void {
  state.discardPile.push(...instanceIds);
}

/** Opens the next tweet. On reshuffle the outgoing tweet is kept out so it cannot repeat at once. */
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
