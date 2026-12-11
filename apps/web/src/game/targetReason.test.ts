import { describe, expect, it } from 'vitest';
import { unavailableTargetReason, type TargetFacts } from './targetReason';

const active: TargetFacts = {
  status: 'active',
  handCount: 4,
  selectionStatus: 'pending',
  disconnected: false,
  verified: false,
  blocked: false,
  shadowBanned: false,
};

describe('unavailable target reasons', () => {
  it('explains the public reason in engine order', () => {
    expect(unavailableTargetReason({ ...active, status: 'left' }, 'attack_two')).toBe(
      'Bu oyuncu artık hedef olamaz.',
    );
    expect(unavailableTargetReason({ ...active, status: 'finished' }, 'dm')).toBe(
      'Bu oyuncu artık hedef olamaz.',
    );
    expect(unavailableTargetReason({ ...active, disconnected: true }, 'attack_four')).toBe(
      'Bağlantısı yok.',
    );
    expect(unavailableTargetReason({ ...active, verified: true }, 'block')).toBe(
      'Mavi tik bu tweette hedefli kartları durdurur.',
    );
    expect(unavailableTargetReason({ ...active, handCount: 0 }, 'dm')).toBe('Elinde kart yok.');
    expect(unavailableTargetReason(active, 'note')).toBe('Kilitli yorumu yok.');
    expect(unavailableTargetReason({ ...active, selectionStatus: 'locked' }, 'note')).toBe(
      'Bu kart için seçilemez.',
    );
    expect(unavailableTargetReason({ ...active, blocked: true }, 'block')).toBe('Zaten engelli.');
    expect(unavailableTargetReason({ ...active, shadowBanned: true }, 'shadow')).toBe(
      'Zaten gölge ban.',
    );
    expect(unavailableTargetReason({ ...active, blocked: true }, 'attack_two')).toBe(
      'Bu kart için seçilemez.',
    );
  });
});
