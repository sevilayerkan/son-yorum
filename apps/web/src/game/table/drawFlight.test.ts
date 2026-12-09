import { describe, expect, it } from 'vitest';
import {
  boxFromRect,
  DRAW_BATCH_LIMIT,
  DRAW_FLIGHT_MS,
  drawFlightTransform,
  drawnInstanceIds,
  isUsableBox,
  representativeDraw,
} from './drawFlight.js';

describe('DRAW_FLIGHT_MS', () => {
  it('stays in the 250–420ms movement window', () => {
    expect(DRAW_FLIGHT_MS).toBeGreaterThanOrEqual(250);
    expect(DRAW_FLIGHT_MS).toBeLessThanOrEqual(420);
  });
});

describe('drawnInstanceIds', () => {
  it('does not fly cards from the first snapshot or a reconnect', () => {
    expect(drawnInstanceIds(null, ['a', 'b'])).toEqual([]);
  });

  it('waits until the confirmed hand actually contains a new card', () => {
    expect(drawnInstanceIds(['a', 'b'], ['a', 'b'])).toEqual([]);
  });

  it('returns only the newly drawn instance after a confirmed success', () => {
    expect(drawnInstanceIds(['a', 'b'], ['a', 'b', 'c'])).toEqual(['c']);
  });

  it('does not replay a card that was already in the origin hand', () => {
    expect(drawnInstanceIds(['a', 'b', 'c'], ['a', 'b', 'c'])).toEqual([]);
  });
});

describe('representativeDraw', () => {
  it('shows a short batch and keeps the authoritative total', () => {
    expect(representativeDraw(1)).toEqual({ shown: 1, total: 1 });
    expect(representativeDraw(8)).toEqual({ shown: DRAW_BATCH_LIMIT, total: 8 });
    expect(DRAW_BATCH_LIMIT).toBeLessThanOrEqual(3);
  });
});

describe('drawFlightTransform', () => {
  it('moves and scales from the pile box to the hand box', () => {
    const from = { left: 10, top: 20, width: 80, height: 112 };
    const to = { left: 110, top: 220, width: 160, height: 224 };
    expect(drawFlightTransform(from, to)).toBe('translate(100px, 200px) scale(2, 2)');
    expect(isUsableBox(from)).toBe(true);
    expect(isUsableBox({ left: 0, top: 0, width: 0, height: 10 })).toBe(false);
    expect(boxFromRect({ left: 1, top: 2, width: 3, height: 4 })).toEqual({
      left: 1,
      top: 2,
      width: 3,
      height: 4,
    });
  });
});
