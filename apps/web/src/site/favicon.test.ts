import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const publicFile = (name: string) => new URL(`../../public/${name}`, import.meta.url);

describe('favicon', () => {
  it('links the SVG, ICO and Apple touch icons that ship in public', () => {
    const links = [...html.matchAll(/<link rel="(icon|apple-touch-icon)" href="\/([^"]+)"/g)].map(
      (match) => match[2] ?? '',
    );
    expect(links.sort()).toEqual(['apple-touch-icon.png', 'favicon.ico', 'favicon.svg']);
    for (const name of links) expect(existsSync(publicFile(name)), name).toBe(true);
    expect(html).toContain('type="image/svg+xml"');
  });

  it('keeps the SVG transparent and inside the logo palette', () => {
    const svg = readFileSync(publicFile('favicon.svg'), 'utf8');
    expect(svg).not.toMatch(/<rect/);
    for (const color of ['#00a6fe', '#fff', '#06060f']) expect(svg).toContain(color);
  });

  it('packs 16, 32 and 48 px images into the ICO', () => {
    const ico = readFileSync(publicFile('favicon.ico'));
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, index) => ico[6 + index * 16]);
    expect(sizes).toEqual([16, 32, 48]);
  });
});
