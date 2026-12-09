import { describe, expect, it } from 'vitest';
import { DRAW_FLIGHT_MS } from './drawFlight.js';
import {
  CARD_FLIGHT_MS,
  cardsLeftHand,
  commentFlightIds,
  lockedSubmitCount,
  newlyLockedPlayerIds,
  overlayFace,
  pileSizedBox,
  reservedHiddenIds,
  selectionStatusMap,
  visibleFanCards,
  specialGoesToDiscard,
  uniqueHandDrop,
  unlockedPlayerIds,
  specialDiscardAfterPlay,
} from './playFlight.js';

describe('CARD_FLIGHT_MS', () => {
  it('reuses the draw duration inside the 250–420ms window', () => {
    expect(CARD_FLIGHT_MS).toBe(DRAW_FLIGHT_MS);
    expect(CARD_FLIGHT_MS).toBeGreaterThanOrEqual(250);
    expect(CARD_FLIGHT_MS).toBeLessThanOrEqual(420);
  });
});

describe('cardsLeftHand', () => {
  it('does not fly on reconnect or the first snapshot', () => {
    expect(cardsLeftHand(null, ['a'])).toEqual([]);
  });

  it('returns only cards that left after a confirmed play', () => {
    expect(cardsLeftHand(['a', 'b', 'c'], ['a', 'c'])).toEqual(['b']);
    expect(cardsLeftHand(['a', 'b'], ['a', 'b'])).toEqual([]);
  });
});

describe('comment lock visuals', () => {
  it('ignores the first public snapshot so reconnect does not replay submits', () => {
    const next = selectionStatusMap([
      { id: 'p1', selectionStatus: 'locked' },
      { id: 'p2', selectionStatus: 'pending' },
    ]);
    expect(newlyLockedPlayerIds(null, next)).toEqual([]);
    expect(unlockedPlayerIds(null, next)).toEqual([]);
  });

  it('flies only a newly locked player', () => {
    const prev = selectionStatusMap([
      { id: 'p1', selectionStatus: 'pending' },
      { id: 'p2', selectionStatus: 'pending' },
    ]);
    const next = selectionStatusMap([
      { id: 'p1', selectionStatus: 'locked' },
      { id: 'p2', selectionStatus: 'pending' },
    ]);
    expect(newlyLockedPlayerIds(prev, next)).toEqual(['p1']);
    expect(newlyLockedPlayerIds(next, next)).toEqual([]);
  });

  it('reconciles an invalidated lock back to the server state', () => {
    const prev = selectionStatusMap([{ id: 'p1', selectionStatus: 'locked' }]);
    const next = selectionStatusMap([{ id: 'p1', selectionStatus: 'pending' }]);
    expect(unlockedPlayerIds(prev, next)).toEqual(['p1']);
    expect(lockedSubmitCount([{ id: 'p1', selectionStatus: 'pending' }])).toBe(0);
  });

  it('counts one face-down slot per locked player', () => {
    expect(
      lockedSubmitCount([
        { id: 'p1', selectionStatus: 'locked' },
        { id: 'p2', selectionStatus: 'locked' },
        { id: 'p3', selectionStatus: 'passed' },
      ]),
    ).toBe(2);
  });

  it('hides reserved cards only after the selection is locked', () => {
    const selection = {
      commentIds: ['c1'],
      keyboard: null,
      floodId: 'f1',
      pinId: 'p1',
    };
    expect(reservedHiddenIds(false, selection)).toEqual([]);
    expect(reservedHiddenIds(true, selection)).toEqual(['c1', 'f1', 'p1']);
    expect(reservedHiddenIds(true, null)).toEqual([]);
  });

  it('drops reserved cards from the fan without mutating the source hand', () => {
    const cards = [{ instanceId: 'a' }, { instanceId: 'b' }, { instanceId: 'c' }];
    expect(visibleFanCards(cards, ['b'])).toEqual([{ instanceId: 'a' }, { instanceId: 'c' }]);
    expect(cards).toHaveLength(3);
    expect(visibleFanCards(cards, [])).toEqual(cards);
    expect(visibleFanCards(cards, ['ghost'])).toEqual(cards);
  });

  it('flies only the comments that were actually in the origin hand', () => {
    expect(commentFlightIds(['c1', 'c2'], ['c2', 'ghost'])).toEqual(['c2']);
    expect(commentFlightIds(null, ['c1'])).toEqual([]);
  });
});

describe('overlay privacy', () => {
  it('never puts a comment face on a flight overlay', () => {
    const secret = { kind: 'comment' as const, title: 'gizli yorum', body: 'taslak' };
    expect(overlayFace('comment', secret)).toBeNull();
    expect(overlayFace('comment', null)).toBeNull();
    expect(overlayFace('special', null)).toBeNull();
    expect(
      overlayFace('special', {
        kind: 'special',
        effectId: 'attack_two',
        title: 'Linç',
        body: '',
      })?.title,
    ).toBe('Linç');
  });
});

describe('special play plan', () => {
  it('continues to discard only when the discard pile actually grew', () => {
    expect(specialGoesToDiscard(true)).toBe(true);
    expect(specialGoesToDiscard(false)).toBe(false);
  });

  it('keeps Linç and Viral oldu on the table until the chain resolves', () => {
    expect(specialDiscardAfterPlay('attack_two')).toBe(false);
    expect(specialDiscardAfterPlay('attack_four')).toBe(false);
    expect(specialDiscardAfterPlay('trend')).toBe(true);
    expect(specialDiscardAfterPlay('shield')).toBe(true);
  });

  it('picks a unique hand-count drop as the remote actor', () => {
    const prev = [
      { id: 'p1', handCount: 6 },
      { id: 'p2', handCount: 6 },
    ];
    expect(uniqueHandDrop(null, prev)).toBeNull();
    expect(
      uniqueHandDrop(prev, [
        { id: 'p1', handCount: 5 },
        { id: 'p2', handCount: 6 },
      ]),
    ).toBe('p1');
    expect(
      uniqueHandDrop(prev, [
        { id: 'p1', handCount: 5 },
        { id: 'p2', handCount: 5 },
      ]),
    ).toBeNull();
  });

  it('centers a pile-sized landing box inside a larger area', () => {
    expect(pileSizedBox({ left: 0, top: 0, width: 200, height: 200 }, 80, 112)).toEqual({
      left: 60,
      top: 44,
      width: 80,
      height: 112,
    });
  });
});
