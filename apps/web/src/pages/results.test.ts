import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPPORT_URL } from './ResultsPage';

const page = readFileSync(new URL('./ResultsPage.tsx', import.meta.url), 'utf8');

describe('results support link', () => {
  it('points to the Buy Me a Coffee page', () => {
    expect(SUPPORT_URL).toBe('https://buymeacoffee.com/notdepressedeveloper');
  });

  it('asks for support and opens the page in a new tab', () => {
    expect(page).toContain('Oyunu beğendin mi?');
    expect(page).toContain("Devamının gelmesi için Son Yorum!'u desteklemek ister misin?");
    expect(page).toContain(
      '<a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">',
    );
    expect(page).toContain('(yeni sekmede açılır)');
  });
});
