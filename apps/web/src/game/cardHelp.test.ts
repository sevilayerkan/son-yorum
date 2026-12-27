import { describe, expect, it } from 'vitest';
import { cardHelpText, pileCardHelp, unavailableReason } from './cardHelp';
import { holdOpensHelp, LONG_PRESS_MS, pointerDragSuppressesClick } from './cardPress';
import { freshHostEvents } from './freshEvents';

describe('card help', () => {
  it('describes the open discard special in full', () => {
    const text = pileCardHelp('note');
    expect(text).toContain('Son açık kart: Topluluk notu.');
    expect(text).toContain('Hamle');
    expect(text).toContain('kilitli yorumunu geri verir');
  });

  it('names the effect, the category, and the current Retweet copy', () => {
    const text = cardHelpText({
      kind: 'special',
      title: 'Retweet',
      effectId: 'retweet',
      copiedEffect: 'attack_four',
      unavailable: null,
    });
    expect(text).toContain('Retweet');
    expect(text).toContain('Viral oldu');
    expect(text).toContain('Hamle ve reaksiyon');
    expect(text).not.toContain('kopyalanacak bir etki yok');
  });

  it('explains why a card cannot be played', () => {
    const reason = unavailableReason({
      because: 'special-not-now',
      myTurn: false,
      locked: false,
      shadowed: true,
      alreadyVerified: false,
      effectId: 'block',
      retweetEmpty: false,
    });
    expect(reason).toBe('Gölge ban bu tweette bu kartı engelliyor.');
    const help = cardHelpText({
      kind: 'special',
      title: 'Engelle',
      effectId: 'block',
      copiedEffect: null,
      unavailable: reason,
    });
    expect(help).toContain('Hamle.');
    expect(help).toContain(reason);
  });

  it('keeps a short touch from playing and a long press from being a click', () => {
    expect(holdOpensHelp('mouse', LONG_PRESS_MS)).toBe(false);
    expect(holdOpensHelp('touch', LONG_PRESS_MS - 1)).toBe(false);
    expect(holdOpensHelp('touch', LONG_PRESS_MS)).toBe(true);
    expect(pointerDragSuppressesClick(2, 3)).toBe(false);
    expect(pointerDragSuppressesClick(12, 0)).toBe(true);
    expect(pointerDragSuppressesClick(0, -12)).toBe(true);
  });
});

describe('host event window', () => {
  it('still yields the newest cue after the buffer stops growing', () => {
    const older = Array.from({ length: 80 }, (_, index) => ({
      type: 'cardsDrawn' as const,
      playerId: `p${String(index)}`,
      count: 1,
      reason: 'voluntary' as const,
    }));
    const arrived = { type: 'attackShielded' as const, playerId: 'p1' };
    const capped = [...older, arrived].slice(-80);
    expect(freshHostEvents(older, capped)).toEqual([arrived]);
    expect(freshHostEvents([], capped)).toEqual([]);
    expect(freshHostEvents(older, [arrived])).toEqual([]);
  });
});
