import type { GameState } from './types.js';

/** Returns human-readable invariant violations; an empty array means the state is consistent. */
export function checkInvariants(state: GameState): string[] {
  const violations: string[] = [];

  const seen = new Map<string, string>();
  const place = (instanceId: string, zone: string): void => {
    const previous = seen.get(instanceId);
    if (previous !== undefined) {
      violations.push(`Card ${instanceId} is in both ${previous} and ${zone}`);
    }
    seen.set(instanceId, zone);
    if (state.cards[instanceId] === undefined) violations.push(`Unknown card ${instanceId}`);
  };
  for (const [playerId, hand] of Object.entries(state.hands)) {
    for (const id of hand) place(id, `hand:${playerId}`);
  }
  for (const [playerId, played] of Object.entries(state.table)) {
    for (const id of played) place(id, `table:${playerId}`);
  }
  for (const id of state.drawPile) place(id, 'drawPile');
  for (const id of state.discardPile) place(id, 'discardPile');
  const totalCards = Object.keys(state.cards).length;
  if (seen.size !== totalCards) {
    violations.push(`Expected ${totalCards} cards in zones, found ${seen.size}`);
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

  for (const [playerId, selection] of Object.entries(state.selections)) {
    const hand = state.hands[playerId] ?? [];
    if (state.phase === 'COMMENT_SELECTION') {
      for (const id of selection.instanceIds) {
        if (!hand.includes(id)) violations.push(`Selected card ${id} not in hand of ${playerId}`);
      }
    }
  }

  const ranks = state.rankings.map((id) => state.players[id]?.rank);
  ranks.forEach((rank, index) => {
    if (rank !== index + 1) violations.push(`Rank mismatch at position ${index + 1}`);
  });
  for (const player of Object.values(state.players)) {
    if (player.status === 'finished' && !state.rankings.includes(player.id)) {
      violations.push(`Finished player ${player.id} has no ranking`);
    }
  }

  const current = state.specialTurn.currentPlayerId;
  if (state.phase === 'SPECIAL_TURNS' && (current === null || !isActivePlayer(state, current))) {
    violations.push('Current special turn player is not active');
  }

  return violations;
}

function isActivePlayer(state: GameState, playerId: string): boolean {
  return state.players[playerId]?.status === 'active';
}
