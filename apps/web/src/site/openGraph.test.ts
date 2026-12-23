import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ORIGIN = 'https://sonyorum.notdepressed.dev';
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

function meta(attribute: 'property' | 'name', key: string): string | undefined {
  const pattern = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="([^"]*)"`);
  return pattern.exec(html.replace(/\s+/g, ' '))?.[1];
}

describe('open graph preview', () => {
  it('points Open Graph and Twitter Card at absolute production URLs', () => {
    expect(meta('property', 'og:url')).toBe(`${ORIGIN}/`);
    expect(meta('property', 'og:image')).toBe(`${ORIGIN}/og-image.png`);
    expect(meta('name', 'twitter:image')).toBe(`${ORIGIN}/og-image.png`);
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    expect(meta('property', 'og:image:width')).toBe('1200');
    expect(meta('property', 'og:image:height')).toBe('630');
    expect(meta('property', 'og:title')).toBe('Son Yorum!');
    expect(meta('property', 'og:description')).toContain('2–16 kişilik parti oyunu');
    expect(meta('property', 'og:image:alt')).toBeTruthy();
  });

  it('ships a 1200x630 PNG under the referenced path', () => {
    const file = new URL('../../public/og-image.png', import.meta.url);
    expect(existsSync(file)).toBe(true);
    const png = readFileSync(file);
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
    expect(png.length).toBeLessThan(300_000);
  });

  it('never carries a room path or code in the shared metadata', () => {
    const shared = html.match(/<meta[^>]+content="[^"]*"/g) ?? [];
    for (const tag of shared) expect(tag).not.toMatch(/\/room\//);
  });
});
