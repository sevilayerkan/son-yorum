import { loadCatalog } from '@son-yorum/content';
import { cardPoolStats } from './poolStats';

const catalog = loadCatalog();

export const specialCards = catalog.specials;

export const cardPool = cardPoolStats(catalog);

const texts = new Map<string, string>(
  [...catalog.tweets, ...catalog.comments, ...catalog.specials].map((card) => [card.id, card.text]),
);

export function cardText(contentId: string): string {
  return texts.get(contentId) ?? contentId;
}
