import type {
  CommentDefinition,
  ContentCatalog,
  SpecialDefinition,
  TweetDefinition,
} from '@son-yorum/engine';
import commentsJson from '../comments.json' with { type: 'json' };
import specialsJson from '../specials.json' with { type: 'json' };
import tweetsJson from '../tweets.json' with { type: 'json' };

export const tweets = tweetsJson as TweetDefinition[];
export const comments = commentsJson as CommentDefinition[];
export const specials = specialsJson as SpecialDefinition[];

export function loadCatalog(): ContentCatalog {
  return { tweets, comments, specials };
}
