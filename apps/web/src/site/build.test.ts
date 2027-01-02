import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSession, loadSession, saveSession } from '../game/session';
import { getLanguage, startLanguage } from '../i18n';
import { startPath } from './AppRouter';
import { inviteLink, publicFile } from './build';
import { SITE_ORIGIN } from './seo';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('itch.io package', () => {
  it('finds public files from a subfolder and from the site root', () => {
    expect(publicFile('media/a.webp', './')).toBe('./media/a.webp');
    expect(publicFile('media/a.webp', '/')).toBe('/media/a.webp');
  });

  it('builds invites on the address it is given', () => {
    expect(inviteLink('ABC123', SITE_ORIGIN)).toBe(
      'https://sonyorum.notdepressed.dev/join?code=ABC123',
    );
  });

  it('starts in the default language until the player picks one', () => {
    expect(getLanguage()).toBe('tr');
    expect(startLanguage(null, 'en')).toBe('en');
    expect(startLanguage('tr', 'en')).toBe('tr');
    expect(startLanguage('en', 'tr')).toBe('en');
    expect(startLanguage('xx', 'tr')).toBe('tr');
  });

  it('returns only to a room after a reload', () => {
    expect(startPath('/room/ABC123/play')).toBe('/room/ABC123/play');
    expect(startPath('/room/ABC123')).toBe('/room/ABC123');
    expect(startPath('/rules')).toBe('/');
    expect(startPath('//evil.test')).toBe('/');
    expect(startPath(null)).toBe('/');
  });

  it('keeps the room session when the browser blocks storage in an iframe', () => {
    const blocked = (): never => {
      throw new Error('blocked');
    };
    vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    const session = {
      roomCode: 'ABC123',
      token: 'secret',
      playerId: 'p1',
      role: 'player' as const,
    };
    saveSession(session);
    expect(loadSession('ABC123')).toEqual(session);
    clearSession('ABC123');
    expect(loadSession('ABC123')).toBeNull();
  });
});
