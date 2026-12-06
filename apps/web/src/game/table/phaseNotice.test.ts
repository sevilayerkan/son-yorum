import { describe, expect, it } from 'vitest';
import { phaseNotice } from './phaseNotice.js';

describe('phaseNotice', () => {
  it('explains the joker window and the comment window', () => {
    expect(phaseNotice('SPECIAL_TURNS')?.title).toBe('Joker');
    expect(phaseNotice('COMMENT_SELECTION')?.title).toBe('Yorum seç');
    expect(phaseNotice('SPECIAL_TURNS')?.body).toContain('Sıra yok');
    expect(phaseNotice('SPECIAL_TURNS')?.body).toContain('Çekmek zorunlu değil');
    expect(phaseNotice('SPECIAL_TURNS', { hasSpecial: false })?.body).toContain(
      'Çekmek zorunda değilsin',
    );
    expect(phaseNotice('COMMENT_SELECTION')?.body).toContain('yeşil karta bas');
    expect(phaseNotice('NOTE_WINDOW')).toBeNull();
    expect(phaseNotice('DISCUSSION')).toBeNull();
  });
});
