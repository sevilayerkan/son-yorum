import { describe, expect, it } from 'vitest';
import { phaseNotice } from './phaseNotice.js';

describe('phaseNotice', () => {
  it('describes the sequential phases', () => {
    expect(phaseNotice('TURN')?.title).toBe('Sıra');
    expect(phaseNotice('TURN')?.body).toContain('bir kart çek');
    expect(phaseNotice('EVALUATION')?.title).toBe('Değerlendirme');
    expect(phaseNotice('EVALUATION')?.body).toContain('kendiliğinden yapılmaz');
    expect(phaseNotice('PIN_BONUS')?.title).toBe('Başa sabitle');
    expect(phaseNotice('PIN_BONUS')?.body).toContain('etkisi yoktur');
    expect(phaseNotice('FINISHED')).toBeNull();
    expect(phaseNotice('EVALUATION', 'host')).toEqual(phaseNotice('EVALUATION'));
    expect(phaseNotice('EVALUATION', 'vote')?.title).toBe('Oylama');
    expect(phaseNotice('EVALUATION', 'vote')?.body).toContain('oy değiştirilemez');
  });
});
