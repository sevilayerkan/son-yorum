import { describe, expect, it } from 'vitest';
import {
  CARD_WIDTH_PX,
  EVALUATION_CLASS,
  fanDegrees,
  HAND_DOCK_CLASS,
  handGeometry,
  MIN_STEP_PX,
  WINNER_CONTROL_CLASS,
} from './handLayout.js';

describe('handGeometry', () => {
  it.each([1, 6, 12, 20, 30])('keeps card width readable for %i cards', (count) => {
    for (const width of [360, 390, 768, 1024, 1440]) {
      const layout = handGeometry(count, width);
      expect(layout.cardWidthPx).toBe(CARD_WIDTH_PX);
      expect(layout.stepPx).toBeGreaterThanOrEqual(MIN_STEP_PX);
      expect(layout.liftPx).toBeGreaterThan(0);
    }
  });

  it('stays spacious for a small hand and scrolls a crowded phone hand', () => {
    const single = handGeometry(1, 360);
    expect(single.edgeAngle).toBe(0);
    expect(single.scroll).toBe(false);
    const six = handGeometry(6, 1440);
    expect(six.scroll).toBe(false);
    expect(six.stepPx).toBeGreaterThan(80);
    const phone = handGeometry(6, 360);
    expect(phone.stepPx).toBeGreaterThan(80);
    expect(phone.scroll).toBe(true);
    const crowd = handGeometry(30, 360);
    expect(crowd.scroll).toBe(true);
    expect(crowd.stepPx).toBe(MIN_STEP_PX);
    expect(handGeometry(30, 1440).cardWidthPx).toBe(CARD_WIDTH_PX);
  });

  it('fans around the middle and lifts a focused card', () => {
    expect(fanDegrees(0, 1, 6)).toBe(0);
    expect(fanDegrees(0, 6, 6)).toBeCloseTo(-6);
    expect(fanDegrees(5, 6, 6)).toBeCloseTo(6);
    expect(fanDegrees(2, 6, 6)).toBeCloseTo(-1.2);
    expect(handGeometry(12, 768).edgeAngle).toBeLessThan(handGeometry(6, 768).edgeAngle);
  });
});

describe('winner controls', () => {
  it('keeps evaluation actions above the docked hand', () => {
    expect(WINNER_CONTROL_CLASS).toContain('z-10');
    expect(WINNER_CONTROL_CLASS).toContain('btn-play');
    expect(EVALUATION_CLASS).toContain('evaluation-board');
    expect(EVALUATION_CLASS).toContain('z-10');
    expect(HAND_DOCK_CLASS).toContain('hand-dock');
    expect(HAND_DOCK_CLASS).toContain('overflow-y-auto');
  });
});
