import { MATCH_DECK_COMMENTS, type ContentCatalog } from '@son-yorum/engine';

export interface CardPoolStats {
  tweets: number;
  comments: number;
  specialCopies: number;
  specialTypes: number;
  /** Every physical card in the catalog: tweets, comments and special copies. */
  total: number;
  /** Comments one match samples from the catalog. */
  matchComments: number;
  /** Special copies one match uses (all of them). */
  matchSpecials: number;
  /** Playable deck of one match: sampled comments plus special copies. */
  matchDeck: number;
}

export function cardPoolStats(catalog: ContentCatalog): CardPoolStats {
  const tweets = catalog.tweets.length;
  const comments = catalog.comments.length;
  const specialCopies = catalog.specials.reduce((sum, card) => sum + card.copyCount, 0);
  const specialTypes = new Set(catalog.specials.map((card) => card.effectId)).size;
  const matchComments = Math.min(comments, MATCH_DECK_COMMENTS);
  return {
    tweets,
    comments,
    specialCopies,
    specialTypes,
    total: tweets + comments + specialCopies,
    matchComments,
    matchSpecials: specialCopies,
    matchDeck: matchComments + specialCopies,
  };
}
