import { isActive, ownedCardCount } from './players.js';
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
  for (const [playerId, entry] of Object.entries(state.table)) {
    for (const id of [...entry.commentIds, ...entry.specialIds]) place(id, `table:${playerId}`);
  }
  for (const id of state.pendingAttack?.cardIds ?? []) place(id, 'attackChain');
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

  if (state.phase === 'COMMENT_SELECTION') {
    for (const [playerId, selection] of Object.entries(state.selections)) {
      const hand = state.hands[playerId] ?? [];
      const ids = [
        ...selection.commentIds,
        ...[selection.keyboard?.instanceId, selection.floodId, selection.pinId].filter(
          (id): id is string => typeof id === 'string',
        ),
      ];
      for (const id of ids) {
        if (!hand.includes(id)) violations.push(`Selected card ${id} not in hand of ${playerId}`);
      }
    }
  }

  state.rankings.forEach((id, index) => {
    if (state.players[id]?.rank !== index + 1) {
      violations.push(`Rank mismatch at position ${index + 1}`);
    }
  });
  for (const player of Object.values(state.players)) {
    if (player.status === 'finished' && !state.rankings.includes(player.id)) {
      violations.push(`Finished player ${player.id} has no ranking`);
    }
    if (player.status === 'active' && ownedCardCount(state, player.id) === 0) {
      violations.push(`Active player ${player.id} has no cards`);
    }
  }

  const current = state.turn.currentPlayerId;
  const waitingOnTurn =
    (state.phase === 'SPECIAL_TURNS' && state.pendingAttack === null) ||
    (state.phase === 'NOTE_WINDOW' && state.noteReselect === null);
  if (waitingOnTurn && (current === null || !isActive(state, current))) {
    violations.push(`Current turn player is not active in ${state.phase}`);
  }
  if (state.pendingAttack && !isActive(state, state.pendingAttack.targetId)) {
    violations.push('Attack target is not active');
  }

  return violations;
}
