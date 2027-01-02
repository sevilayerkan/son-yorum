import { loadCatalog } from '@son-yorum/content';
import { CAPS_ONLY_MIN, capsComments } from '@son-yorum/engine';
import type { DeckLanguage } from '@son-yorum/shared';
import { publicFile } from '../site/build';
import { cardPoolStats, type CardPoolStats } from './poolStats';

const catalog = loadCatalog('tr');
const englishCatalog = loadCatalog('en');

export const specialCards = catalog.specials;

/** Deck sizes by deck language. */
export const cardPools: Record<DeckLanguage, CardPoolStats> = {
  tr: cardPoolStats(catalog),
  en: cardPoolStats(englishCatalog),
};

/** Whether a deck has enough pictures for a caps-only match. The lobby hides the choice if not. */
export const capsReady: Record<DeckLanguage, boolean> = {
  tr: capsComments(catalog).length >= CAPS_ONLY_MIN,
  en: capsComments(englishCatalog).length >= CAPS_ONLY_MIN,
};

/** Both decks: a card shows in its room's language, whatever the interface language is. */
const playable = [
  ...catalog.tweets,
  ...catalog.comments,
  ...englishCatalog.tweets,
  ...englishCatalog.comments,
];

const texts = new Map<string, string>(
  [...playable, ...catalog.specials].map((card) => [card.id, card.text]),
);

const tweets = new Map(
  [...catalog.tweets, ...englishCatalog.tweets].map((tweet) => [tweet.id, tweet]),
);

export interface CardImage {
  src: string;
  alt: string;
}

const images = new Map<string, CardImage>();
for (const card of playable) {
  if (card.image === undefined) continue;
  const alt = card.type === 'tweet' ? (card.imageAlt ?? '') : card.text;
  images.set(card.id, { src: publicFile(`media/${card.image}`), alt });
}

/** The picture of a caps comment or a photo post. Text-only cards have none. */
export function cardImage(contentId: string): CardImage | undefined {
  return images.get(contentId);
}

export interface CardVideo {
  src: string;
  alt: string;
  poster?: string;
}

/** The short clip of a video post. */
export function cardVideo(contentId: string): CardVideo | undefined {
  const tweet = tweets.get(contentId);
  if (tweet?.video === undefined) return undefined;
  return {
    src: publicFile(`media/${tweet.video}`),
    alt: tweet.imageAlt ?? '',
    ...(tweet.image === undefined ? {} : { poster: publicFile(`media/${tweet.image}`) }),
  };
}

export function cardText(contentId: string): string {
  return texts.get(contentId) ?? contentId;
}
