import { loadCatalog } from '@son-yorum/content';
import { cardPoolStats } from './poolStats';

const catalog = loadCatalog();

export const specialCards = catalog.specials;

export const cardPool = cardPoolStats(catalog);

const texts = new Map<string, string>(
  [...catalog.tweets, ...catalog.comments, ...catalog.specials].map((card) => [card.id, card.text]),
);

export interface CardImage {
  src: string;
  alt: string;
}

const images = new Map<string, CardImage>();
for (const card of [...catalog.tweets, ...catalog.comments]) {
  if (card.image === undefined) continue;
  const alt = card.type === 'tweet' ? (card.imageAlt ?? '') : card.text;
  images.set(card.id, { src: `/media/${card.image}`, alt });
}

/** The picture of a caps comment or a photo post. Text-only cards have none. */
export function cardImage(contentId: string): CardImage | undefined {
  return images.get(contentId);
}

export function cardText(contentId: string): string {
  return texts.get(contentId) ?? contentId;
}
