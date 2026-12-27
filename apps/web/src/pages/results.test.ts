import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEFT_ROOM_MESSAGE } from '../game/GameContext';
import { SUPPORT_URL } from '../site/SupportBox';

const box = readFileSync(new URL('../site/SupportBox.tsx', import.meta.url), 'utf8');
const results = readFileSync(new URL('./ResultsPage.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');

describe('support link', () => {
  it('points to the Buy Me a Coffee page', () => {
    expect(SUPPORT_URL).toBe('https://buymeacoffee.com/notdepressedeveloper');
  });

  it('asks for support and opens the page in a new tab', () => {
    expect(box).toContain('Oyunu beğendin mi?');
    expect(box).toContain("Devamının gelmesi için Son Yorum!'u desteklemek ister misin?");
    expect(box).toContain(
      '<a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">',
    );
    expect(box).toContain('(yeni sekmede açılır)');
  });

  it('appears on the results screen and after leaving a room, not after a rejected join', () => {
    expect(results).toContain('<SupportBox />');
    expect(LEFT_ROOM_MESSAGE).toBe('Odadan ayrıldın.');
    expect(app).toContain('{closed === LEFT_ROOM_MESSAGE ? <SupportBox /> : null}');
  });
});
