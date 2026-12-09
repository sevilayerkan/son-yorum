import { describe, expect, it } from 'vitest';
import { cardTipVisible, placeCardTooltip } from './cardTooltip.js';

const viewport = { width: 1024, height: 768 };
const card = { top: 520, left: 400, width: 144, height: 176 };

describe('placeCardTooltip', () => {
  it('floats above the card without moving the card box', () => {
    const anchor = { ...card };
    const placed = placeCardTooltip(anchor, { width: 180, height: 40 }, viewport);
    expect(placed.above).toBe(true);
    expect(placed.top).toBe(anchor.top - 8 - 40);
    expect(placed.left).toBe(anchor.left + anchor.width / 2 - 90);
    expect(anchor).toEqual(card);
  });

  it('keeps a short and a long description off the card layout', () => {
    const short = placeCardTooltip(card, { width: 120, height: 28 }, viewport);
    const long = placeCardTooltip(card, { width: 320, height: 96 }, viewport);
    expect(short.top).not.toBe(long.top);
    expect(short.above).toBe(true);
    expect(long.above).toBe(true);
    expect(long.left).toBeGreaterThanOrEqual(8);
    expect(long.left + 320).toBeLessThanOrEqual(viewport.width - 8);
  });

  it('stays inside the viewport for the first and last cards', () => {
    const first = placeCardTooltip(
      { top: 500, left: -20, width: 144, height: 176 },
      { width: 220, height: 64 },
      { width: 360, height: 740 },
    );
    const last = placeCardTooltip(
      { top: 500, left: 280, width: 144, height: 176 },
      { width: 220, height: 64 },
      { width: 360, height: 740 },
    );
    expect(first.left).toBe(8);
    expect(last.left + 220).toBeLessThanOrEqual(360 - 8);
    expect(first.top).toBeGreaterThanOrEqual(8);
    expect(last.top).toBeGreaterThanOrEqual(8);
  });

  it('drops below the card when the top edge has no room', () => {
    const placed = placeCardTooltip(
      { top: 12, left: 80, width: 144, height: 176 },
      { width: 200, height: 48 },
      viewport,
    );
    expect(placed.above).toBe(false);
    expect(placed.top).toBe(12 + 176 + 8);
  });

  it('clamps a description that is taller than the free space', () => {
    const placed = placeCardTooltip(card, { width: 200, height: 700 }, viewport);
    expect(placed.top).toBeGreaterThanOrEqual(8);
    expect(placed.top + 700).toBeLessThanOrEqual(viewport.height - 8);
  });
});

describe('cardTipVisible', () => {
  const frame = { top: 400, left: 200, width: 600, height: 220 };

  it('shows a card inside the hand and hides one scrolled away', () => {
    expect(cardTipVisible(card, frame)).toBe(true);
    expect(cardTipVisible({ top: 520, left: 900, width: 144, height: 176 }, frame)).toBe(false);
  });
});
