import { isActive } from './players.js';
import type { GameState } from './types.js';

/** Returns human-readable invariant violations. An empty array means the state is consistent. */
export function checkInvariants(state: GameState): string[] {
  const violations: string[] = [];
  const seen = new Map<string, string>();
  const place = (instanceId: string, zone: string): void => {
    const previous = seen.get(instanceId);
    if (previous !== undefined)
      violations.push(`Card ${instanceId} is in both ${previous} and ${zone}`);
    seen.set(instanceId, zone);
    if (state.cards[instanceId] === undefined) violations.push(`Unknown card ${instanceId}`);
  };
  for (const [playerId, hand] of Object.entries(state.hands)) {
    for (const id of hand) place(id, `hand:${playerId}`);
  }
  for (const [playerId, submission] of Object.entries(state.submissions)) {
    for (const id of [...submission.commentIds, ...submission.supportIds]) {
      place(id, `submission:${playerId}`);
    }
  }
  for (const id of state.pendingAttack?.cardIds ?? []) place(id, 'attackChain');
  for (const id of state.drawPile) place(id, 'drawPile');
  for (const id of state.discardPile) place(id, 'discardPile');
  if (seen.size !== Object.keys(state.cards).length) {
    violations.push(
      `Expected ${Object.keys(state.cards).length} cards in zones, found ${seen.size}`,
    );
  }

  const tweetZones = [
    ...state.tweetDeck,
    ...state.usedTweets,
    ...(state.currentTweetId === null ? [] : [state.currentTweetId]),
  ];
  const totalTweets = Object.keys(state.tweets).length;
  if (tweetZones.length !== totalTweets || new Set(tweetZones).size !== totalTweets) {
    violations.push(`Tweet conservation broken: ${tweetZones.length}/${totalTweets}`);
  }

  const viral = Object.values(state.cards).filter((card) => card.effectId === 'attack_four').length;
  if (viral > 2) violations.push(`Viral copies ${viral} exceed 2`);

  for (const id of state.seatOrder) {
    if (isActive(state, id) && (state.hands[id]?.length ?? 0) === 0) {
      violations.push(`Active player ${id} has an empty hand`);
    }
  }
  return violations;
}
