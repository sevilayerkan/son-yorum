import { existsSync } from 'node:fs';
import { loadCatalog } from '@son-yorum/content';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cardImage } from './content';
import { CardFace } from './table/PlayingCard';
import { TweetPost } from './table/TweetPost';

const catalog = loadCatalog();
const image = { src: '/media/ornek.webp', alt: 'Şaşkın kedi' };

describe('card pictures', () => {
  it('points every picture at a shipped file and describes photo posts', () => {
    for (const card of [...catalog.tweets, ...catalog.comments]) {
      if (card.type === 'tweet') {
        expect(card.image === undefined, card.id).toBe((card.imageAlt ?? '').trim() === '');
      }
      if (card.image === undefined) {
        expect(cardImage(card.id)).toBeUndefined();
        continue;
      }
      expect(card.image, card.id).toMatch(/^[a-z0-9-]+\.(webp|png|jpg)$/);
      const file = new URL(`../../public/media/${card.image}`, import.meta.url);
      expect(existsSync(file), `${card.id}: ${card.image}`).toBe(true);
    }
  });

  it('draws a caps comment as its picture and keeps the text as the description', () => {
    const face = { kind: 'comment' as const, title: 'Şaşkın kedi', body: '' };
    const caps = renderToStaticMarkup(createElement(CardFace, { ...face, image }));
    expect(caps).toContain('src="/media/ornek.webp"');
    expect(caps).toContain('alt="Şaşkın kedi"');
    expect(renderToStaticMarkup(createElement(CardFace, face))).not.toContain('<img');
  });

  it('draws a photo post above its caption', () => {
    const post = renderToStaticMarkup(
      createElement(TweetPost, { text: 'Tatil bitti', round: 1, image }),
    );
    expect(post.indexOf('/media/ornek.webp')).toBeGreaterThan(-1);
    expect(post.indexOf('/media/ornek.webp')).toBeLessThan(post.indexOf('Tatil bitti'));
  });
});
