import { loadCatalog } from '@son-yorum/content';

const catalog = loadCatalog();

const texts = new Map<string, string>(
  [...catalog.tweets, ...catalog.comments, ...catalog.specials].map((card) => [card.id, card.text]),
);

export function cardText(contentId: string): string {
  return texts.get(contentId) ?? contentId;
}
