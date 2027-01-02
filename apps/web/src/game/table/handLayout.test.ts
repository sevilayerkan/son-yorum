import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CARD_WIDTH_PX,
  EVALUATION_CLASS,
  fanDegrees,
  HAND_DOCK_CLASS,
  handGeometry,
  MIN_STEP_PX,
  NARROW_HAND_PX,
  NATURAL_STEP_PX,
  READABLE_STEP_PX,
  WINNER_CONTROL_CLASS,
} from './handLayout.js';

const VIEWPORTS = [360, 390, 768, 1024, 1175, 1440, 1920];
const HANDS = [1, 5, 6, 7, 8, 12, 20, 30];

describe('handGeometry', () => {
  it.each(HANDS)('keeps card width readable for %i cards', (count) => {
    for (const width of VIEWPORTS) {
      const layout = handGeometry(count, width);
      expect(layout.cardWidthPx).toBe(CARD_WIDTH_PX);
      expect(layout.stepPx).toBeGreaterThanOrEqual(MIN_STEP_PX);
      expect(layout.stepPx).toBeLessThanOrEqual(NATURAL_STEP_PX);
      expect(layout.liftPx).toBeGreaterThan(0);
      if (width >= NARROW_HAND_PX && layout.stepPx >= CARD_WIDTH_PX) {
        expect(layout.scroll).toBe(false);
      }
    }
  });

  it('lays six and seven cards side by side on a desktop hand', () => {
    for (const count of [6, 7]) {
      for (const width of [1175, 1440, 1920]) {
        const layout = handGeometry(count, width);
        expect(layout.stepPx).toBe(NATURAL_STEP_PX);
        expect(layout.scroll).toBe(false);
        expect(layout.stepPx).toBeGreaterThanOrEqual(CARD_WIDTH_PX);
      }
    }
  });

  it('overlaps only as the hand outgrows the container', () => {
    const narrow = handGeometry(8, 768);
    const wide = handGeometry(8, 1440);
    expect(wide.stepPx).toBeGreaterThan(narrow.stepPx);
    expect(wide.stepPx).toBe(NATURAL_STEP_PX);
    expect(narrow.stepPx).toBeLessThan(CARD_WIDTH_PX);
    expect(handGeometry(12, 1440).stepPx).toBeGreaterThan(handGeometry(20, 1440).stepPx);
    expect(handGeometry(20, 1440).stepPx).toBeGreaterThanOrEqual(handGeometry(30, 1440).stepPx);
  });

  it('scrolls a phone hand instead of crushing comment text', () => {
    const single = handGeometry(1, 360);
    expect(single.edgeAngle).toBe(0);
    expect(single.scroll).toBe(false);
    const phone = handGeometry(7, 360);
    expect(phone.stepPx).toBe(READABLE_STEP_PX);
    expect(phone.scroll).toBe(true);
    const crowd = handGeometry(30, 360);
    expect(crowd.scroll).toBe(true);
    expect(crowd.stepPx).toBe(READABLE_STEP_PX);
    expect(READABLE_STEP_PX).toBeGreaterThanOrEqual(CARD_WIDTH_PX);
    expect(phone.edgeAngle).toBe(2);
  });

  it('fans around the middle and lifts a focused card', () => {
    expect(fanDegrees(0, 1, 6)).toBe(0);
    expect(fanDegrees(0, 6, 6)).toBeCloseTo(-6);
    expect(fanDegrees(5, 6, 6)).toBeCloseTo(6);
    expect(fanDegrees(2, 6, 6)).toBeCloseTo(-1.2);
    expect(handGeometry(12, 768).edgeAngle).toBeLessThan(handGeometry(6, 1440).edgeAngle);
  });
});

describe('winner controls', () => {
  it('keeps evaluation actions above the docked hand', () => {
    expect(WINNER_CONTROL_CLASS).toContain('z-10');
    expect(WINNER_CONTROL_CLASS).toContain('btn-play');
    expect(EVALUATION_CLASS).toContain('evaluation-board');
    expect(EVALUATION_CLASS).toContain('z-10');
    expect(HAND_DOCK_CLASS).toContain('hand-dock');
    expect(HAND_DOCK_CLASS).not.toContain('overflow-y');
  });
});

describe('hand presentation', () => {
  it('keeps inactive cards opaque and does not reserve half the screen', () => {
    const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
    const page = readFileSync(new URL('../../pages/PlayPage.tsx', import.meta.url), 'utf8');
    const quiet = css.slice(css.indexOf('.hand-card.is-quiet'), css.indexOf('.hand-card {'));
    expect(quiet).not.toContain('opacity');
    expect(css).toMatch(/\.hand-card:not\(\.draw-arriving\):hover[\s\S]*?transform:/);
    expect(css).not.toMatch(/\.hand-dock\s*\{[^}]*vh/);
    expect(page).toContain('minmax(0,1fr)_auto');
    expect(page).not.toContain('46vh');
    expect(css).toContain('--hand-scale');
    expect(css).toMatch(/max-width:\s*767px[\s\S]*overflow-y:\s*visible/);
  });

  it('fades content under the hand and keeps the turn hint readable on short screens', () => {
    const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
    expect(css).toMatch(
      /\.play-scroll::after\s*\{[^}]*position:\s*sticky[^}]*pointer-events:\s*none/,
    );
    expect(css).toMatch(/\.phase-guide\s*\{[^}]*flex-shrink:\s*0/);
  });

  it('keeps players and the winner bar outside the scrolling comments', () => {
    const page = readFileSync(new URL('../../pages/PlayPage.tsx', import.meta.url), 'utf8');
    const board = readFileSync(new URL('./RevealBoard.tsx', import.meta.url), 'utf8');
    const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
    const snow = readFileSync(new URL('../../theme/SeasonalLayer.tsx', import.meta.url), 'utf8');
    expect(page).toContain('evaluation-confirm');
    expect(page).toContain('Eli göster');
    expect(page).toContain("table.phase === 'EVALUATION'");
    expect(board).not.toContain('sticky');
    expect(css).toContain("[data-decor='on'] .draw-card-hat::after");
    expect(css).toMatch(/\.draw-card-hat::after\s*\{[^}]*left:\s*-0\.2rem/);
    expect(page).toContain('table-band');
    const voting = readFileSync(new URL('../voting.ts', import.meta.url), 'utf8');
    expect(page).toContain('evaluationCopyFor(');
    expect(voting).toContain('Yorumlar açıldı. Kazanan yorumu seç.');
    expect(board).toContain('Flood · 2 yorum');
    expect(board).toContain("t('Yorum {0}', String(index + 1))");
    expect(board).toContain('Seçildi');
    expect(snow).toContain('•');
  });
});
