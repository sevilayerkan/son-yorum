import { describe, expect, it } from 'vitest';
import { nextRandom, randomInt, shuffleInPlace } from '../src/rng.js';

describe('seeded rng', () => {
  it('produces the same sequence for the same seed', () => {
    const a = { rngState: 123 };
    const b = { rngState: 123 };
    const seqA = Array.from({ length: 20 }, () => nextRandom(a));
    const seqB = Array.from({ length: 20 }, () => nextRandom(b));
    expect(seqA).toEqual(seqB);
    expect(a.rngState).toBe(b.rngState);
  });

  it('stays within [0, 1) and randomInt within bounds', () => {
    const holder = { rngState: 9 };
    for (let i = 0; i < 1000; i++) {
      const value = nextRandom(holder);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      const int = randomInt(holder, 6);
      expect(Number.isInteger(int) && int >= 0 && int < 6).toBe(true);
    }
  });

  it('shuffles into a permutation of the input', () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    const shuffled = [...items];
    shuffleInPlace({ rngState: 5 }, shuffled);
    expect(shuffled).not.toEqual(items);
    expect([...shuffled].sort((x, y) => x - y)).toEqual(items);
  });
});
