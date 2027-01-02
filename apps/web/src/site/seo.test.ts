import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INDEXED_PAGES, canonicalUrl, pageHtml, pageIndexing, sitemapXml } from './seo';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../../index.html');
const flat = (text: string) => text.replace(/\s+/g, ' ');

describe('search engine pages', () => {
  it('gives every page its own title and description of a readable length', () => {
    expect(new Set(INDEXED_PAGES.map((page) => page.title)).size).toBe(INDEXED_PAGES.length);
    expect(new Set(INDEXED_PAGES.map((page) => page.description)).size).toBe(INDEXED_PAGES.length);
    for (const page of INDEXED_PAGES) {
      expect(page.title).toContain('Son Yorum!');
      expect(page.title.length, page.path).toBeLessThanOrEqual(60);
      expect(page.description.length, page.path).toBeLessThanOrEqual(160);
    }
  });

  it('keeps index.html equal to the home page entry', () => {
    const home = INDEXED_PAGES.find((page) => page.path === '/');
    expect(flat(html)).toContain(`<title>${home?.title}</title>`);
    expect(flat(html)).toContain(`name="description" content="${home?.description}"`);
    expect(html).toContain('<link rel="canonical" href="https://sonyorum.notdepressed.dev/" />');
    const data = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1];
    expect(JSON.parse(data ?? '')).toMatchObject({ '@context': 'https://schema.org' });
  });

  it('writes the head of each page and leaves the structured data on the home page', () => {
    for (const page of INDEXED_PAGES.filter((entry) => entry.path !== '/')) {
      const out = flat(pageHtml(html, page));
      const url = canonicalUrl(page);
      expect(out).toContain(`<title>${page.title}</title>`);
      expect(out).toContain(`name="description" content="${page.description}"`);
      expect(out).toContain(`rel="canonical" href="${url}"`);
      expect(out).toContain(`property="og:url" content="${url}"`);
      expect(out).toContain(`property="og:title" content="${page.title}"`);
      expect(out).not.toContain('ld+json');
      expect(out).toContain('<div id="root"></div>');
    }
  });

  it('hides rooms, tools and unknown addresses', () => {
    expect(pageIndexing('/rules/')).toMatchObject({ kind: 'indexed', page: { path: '/rules' } });
    expect(pageIndexing('/').kind).toBe('indexed');
    expect(pageIndexing('/join').kind).toBe('unlisted');
    for (const path of ['/room/ABCDEF', '/room/ABCDEF/play', '/admin', '/dev/sounds', '/nope'])
      expect(pageIndexing(path).kind, path).toBe('hidden');
  });

  it('lists only public pages in the sitemap, and robots.txt points to it', () => {
    const locs = [...sitemapXml().matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locs).toEqual(INDEXED_PAGES.map(canonicalUrl));
    expect(sitemapXml()).not.toMatch(/room|admin|join/);
    expect(read('../../public/robots.txt')).toContain(
      'Sitemap: https://sonyorum.notdepressed.dev/sitemap.xml',
    );
  });
});
