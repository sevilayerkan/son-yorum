import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('host event history', () => {
  it('stays collapsed on narrow screens and hidden from other players', () => {
    const log = readFileSync(new URL('./ActivityLog.tsx', import.meta.url), 'utf8');
    const page = readFileSync(new URL('../../pages/PlayPage.tsx', import.meta.url), 'utf8');
    const home = readFileSync(new URL('../../pages/HomePage.tsx', import.meta.url), 'utf8');
    const solo = readFileSync(new URL('../../pages/SoloPage.tsx', import.meta.url), 'utf8');
    expect(log).toContain('aria-expanded');
    expect(log).toContain('lg:hidden');
    expect(log).toContain('useState(false)');
    expect(page).toContain('isOwner ? <ActivityLog');
    expect(home).toContain('variant="row"');
    expect(solo).toContain('Tek oyunculu');
    expect(solo).toContain('Oyunu başlat');
    expect(solo).toContain('className="sr-only"');
    expect(solo).toContain('type="radio"');
    expect(solo).not.toContain('className="mr-1"');
  });
});
