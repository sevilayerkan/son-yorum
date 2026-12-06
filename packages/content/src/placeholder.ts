import type { CommentDefinition, TweetDefinition } from '@son-yorum/engine';

export const PLACEHOLDER_TWEET_COUNT = 100;
export const PLACEHOLDER_COMMENT_COUNT = 240;

function pad(value: number): string {
  return String(value).padStart(3, '0');
}

/** Development-only stand-ins until the reviewed seed content lands. Every text says TEST. */
export function placeholderTweets(): TweetDefinition[] {
  return Array.from({ length: PLACEHOLDER_TWEET_COUNT }, (_, index) => ({
    id: `tweet_test_${pad(index + 1)}`,
    type: 'tweet',
    text: `[TEST] Örnek tweet ${pad(index + 1)}`,
    tags: ['test'],
  }));
}

export function placeholderComments(): CommentDefinition[] {
  return Array.from({ length: PLACEHOLDER_COMMENT_COUNT }, (_, index) => ({
    id: `comment_test_${pad(index + 1)}`,
    type: 'comment',
    text: `[TEST] Örnek yorum ${pad(index + 1)}`,
    tags: ['test'],
  }));
}
