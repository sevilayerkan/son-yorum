import { describe, expect, it } from 'vitest';
import { rate } from './rates.js';

describe('rate', () => {
  it('returns null for a zero denominator and zero for a real zero', () => {
    expect(rate(0, 0)).toBeNull();
    expect(rate(1, 0)).toBeNull();
    expect(rate(0, 4)).toBe(0);
    expect(rate(1, 4)).toBe(0.25);
  });
});
