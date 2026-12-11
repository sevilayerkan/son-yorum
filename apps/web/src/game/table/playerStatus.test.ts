import { describe, expect, it } from 'vitest';
import { seatStatusLabels, type SeatCard } from './PlayerRail';

function seat(patch: Partial<SeatCard>): SeatCard {
  return {
    id: 'p',
    nickname: 'Çok uzun bir takma ad',
    handCount: 6,
    status: 'active',
    rank: null,
    selectionStatus: null,
    lastCall: null,
    self: false,
    owner: false,
    bot: false,
    turn: false,
    target: false,
    disconnected: false,
    effect: null,
    placement: null,
    ...patch,
  };
}

describe('seatStatusLabels', () => {
  it('wraps real facts instead of a truncated chain', () => {
    expect(seatStatusLabels(seat({ self: true, owner: true, turn: true }), false)).toEqual([
      'Sen',
      'Oda sahibi',
      'Sıra sende',
    ]);
  });

  it('shows who is playing and who has sent a comment', () => {
    expect(seatStatusLabels(seat({ turn: true }), false)).toContain('Oynuyor');
    expect(seatStatusLabels(seat({ selectionStatus: 'locked' }), false)).toEqual(['Gönderdi']);
    expect(seatStatusLabels(seat({ disconnected: true }), false)).toContain('Bağlantı koptu');
    expect(seatStatusLabels(seat({ status: 'finished', rank: 2 }), false)).toEqual([
      'Bitirdi · 2.',
    ]);
  });

  it('uses Bekliyor only when nothing else is happening', () => {
    expect(seatStatusLabels(seat({}), false)).toEqual(['Bekliyor']);
  });
});
