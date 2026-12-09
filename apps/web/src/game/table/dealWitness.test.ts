import { describe, expect, it } from 'vitest';
import {
  consumeDeal,
  consumeMatch,
  markDealPlayed,
  observeRoom,
  resetDealWitness,
} from './dealWitness.js';

describe('deal witness', () => {
  it('plays a witnessed start or rematch once and ignores a fresh resume', () => {
    resetDealWitness();
    observeRoom('ROOM1', 'playing');
    expect(consumeDeal('ROOM1')).toBe(false);

    resetDealWitness();
    observeRoom('ROOM1', 'lobby');
    observeRoom('ROOM1', 'playing');
    expect(consumeDeal('ROOM1')).toBe(true);
    expect(consumeDeal('ROOM1')).toBe(false);

    observeRoom('ROOM1', 'finished');
    expect(consumeMatch('ROOM1')).toBe(true);
    expect(consumeMatch('ROOM1')).toBe(false);

    observeRoom('ROOM1', 'playing');
    expect(consumeDeal('ROOM1')).toBe(true);
  });

  it('does not mark the same deal twice', () => {
    resetDealWitness();
    expect(markDealPlayed('deal:1:2')).toBe(true);
    expect(markDealPlayed('deal:1:2')).toBe(false);
    expect(markDealPlayed('deal:1:3')).toBe(true);
  });
});
