import type { ContentCatalog, SpecialDefinition } from '@son-yorum/engine';
import specialsJson from '../specials.json' with { type: 'json' };
import { placeholderComments, placeholderTweets } from './placeholder.js';

export const specials = specialsJson as SpecialDefinition[];

export function loadCatalog(): ContentCatalog {
  return {
    tweets: placeholderTweets(),
    comments: placeholderComments(),
    specials,
  };
}

export { PLACEHOLDER_COMMENT_COUNT, PLACEHOLDER_TWEET_COUNT } from './placeholder.js';
