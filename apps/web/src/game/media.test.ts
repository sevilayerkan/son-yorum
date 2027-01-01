import { existsSync, statSync } from 'node:fs';
import { loadCatalog } from '@son-yorum/content';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { capsReady, cardImage } from './content';
import { CardFace } from './table/PlayingCard';
import { TweetPost } from './table/TweetPost';

const cards = (['tr', 'en'] as const).flatMap((language) => {
  const catalog = loadCatalog(language);
  return [...catalog.tweets, ...catalog.comments];
});
const MAX_VIDEO_BYTES = 2_000_000;
const image = { src: '/media/ornek.webp', alt: 'Şaşkın kedi' };

describe('card pictures', () => {
  it('opens the caps-only mode for the Turkish deck alone', () => {
    expect(capsReady).toEqual({ tr: true, en: false });
  });

  it('points every picture at a shipped file and describes photo posts', () => {
    for (const card of cards) {
      if (card.type === 'tweet') {
        const textOnly = card.image === undefined && card.video === undefined;
        expect(textOnly, card.id).toBe((card.imageAlt ?? '').trim() === '');
        if (card.video !== undefined) {
          expect(card.video, card.id).toMatch(/^[a-z0-9-]+\.mp4$/);
          const clip = new URL(`../../public/media/${card.video}`, import.meta.url);
          expect(existsSync(clip), `${card.id}: ${card.video}`).toBe(true);
          expect(statSync(clip).size, card.video).toBeLessThanOrEqual(MAX_VIDEO_BYTES);
        }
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

  it('draws a video post silent, described, and still when motion is off', () => {
    const video = { src: '/media/ornek.mp4', alt: 'Kedi masadan düşüyor', poster: image.src };
    const post = (autoPlay: boolean) =>
      renderToStaticMarkup(
        createElement(TweetPost, { text: 'Pazartesi', round: 1, video, image, autoPlay }),
      );
    expect(post(true)).toContain('autoPlay=""');
    expect(post(true)).toContain('muted=""');
    expect(post(true)).toContain('aria-label="Kedi masadan düşüyor"');
    expect(post(true)).not.toContain('<img src="/media');
    expect(post(true)).toContain('Videoyu durdur');
    expect(post(false)).not.toContain('autoPlay');
    expect(post(false)).toContain('Videoyu oynat');
  });

  it('draws a photo post above its caption', () => {
    const post = renderToStaticMarkup(
      createElement(TweetPost, { text: 'Tatil bitti', round: 1, image }),
    );
    expect(post.indexOf('/media/ornek.webp')).toBeGreaterThan(-1);
    expect(post.indexOf('/media/ornek.webp')).toBeLessThan(post.indexOf('Tatil bitti'));
  });
});
