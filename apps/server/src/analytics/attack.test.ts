import { describe, expect, it } from 'vitest';
import { foldAttack } from './attack.js';

describe('attack analytics', () => {
  it('measures a resolved chain and ignores a dropped one', () => {
    expect(
      foldAttack(0, [{ type: 'extend' }, { type: 'extend' }, { type: 'accept', total: 6 }]),
    ).toEqual({
      openCards: 0,
      chains: 1,
      lengthSum: 2,
      penaltySum: 6,
      accepted: 1,
      shielded: 0,
    });
    expect(foldAttack(1, [{ type: 'shield' }])).toMatchObject({
      chains: 1,
      lengthSum: 1,
      penaltySum: 0,
      shielded: 1,
      openCards: 0,
    });
    expect(foldAttack(3, [{ type: 'drop' }])).toMatchObject({
      chains: 0,
      openCards: 0,
      penaltySum: 0,
    });
  });
});
