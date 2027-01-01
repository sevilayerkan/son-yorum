import type {
  CommentDefinition,
  ContentCatalog,
  SpecialDefinition,
  TweetDefinition,
} from '@son-yorum/engine';
import commentsJson from '../comments.json' with { type: 'json' };
import specialsJson from '../specials.json' with { type: 'json' };
import tweetsJson from '../tweets.json' with { type: 'json' };
import commentsEnJson from '../en/comments.json' with { type: 'json' };
import tweetsEnJson from '../en/tweets.json' with { type: 'json' };

export const tweets = tweetsJson as TweetDefinition[];
export const comments = commentsJson as CommentDefinition[];
export const specials = specialsJson as SpecialDefinition[];

export type CatalogLanguage = 'tr' | 'en';

const CATALOGS: Record<CatalogLanguage, ContentCatalog> = {
  tr: { tweets, comments, specials },
  en: {
    tweets: tweetsEnJson as TweetDefinition[],
    comments: commentsEnJson as CommentDefinition[],
    specials,
  },
};

/** The deck of one language. Specials are the same cards, and ids never repeat between decks. */
export function loadCatalog(language: CatalogLanguage = 'tr'): ContentCatalog {
  return { ...CATALOGS[language] };
}
