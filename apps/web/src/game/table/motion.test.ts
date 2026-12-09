import { describe, expect, it } from 'vitest';
import { soundsToPlay } from './audioPolicy.js';
import {
  acceptVisuals,
  callCountdownLabel,
  emptyTransient,
  flightEvents,
  planDeal,
  planTableVisuals,
  primaryLabel,
  publicWinningContent,
  pulseFrom,
  reportVisual,
  shouldResetSeen,
  type TableSnap,
  type VisualEvent,
} from './motion.js';

function seat(id: string, handCount = 6) {
  return {
    id,
    handCount,
    selectionStatus: null,
    lastCall: null,
    status: 'active' as const,
    rank: null,
  };
}

function snap(overrides: Partial<TableSnap> = {}): TableSnap {
  return {
    version: 2,
    phase: 'TURN',
    round: 1,
    tweetContentId: 't1',
    direction: 1,
    attack: null,
    winnerId: null,
    winningCommentId: null,
    lastEffect: null,
    retweetMemory: null,
    discardCount: 0,
    drawCount: 20,
    pinPlayerId: null,
    seats: [seat('p1'), seat('p2'), seat('p3')],
    statuses: [],
    revealed: [],
    ...overrides,
  };
}

describe('planTableVisuals', () => {
  it('does not replay history on the first snapshot or a repeated version', () => {
    const next = snap({
      phase: 'EVALUATION',
      revealed: [{ playerId: 'p1', cards: [{ instanceId: 'c1', contentId: 'comment_001' }] }],
    });
    expect(planTableVisuals(null, next)).toEqual([]);
    expect(planTableVisuals(next, next)).toEqual([]);
    expect(planTableVisuals(next, { ...next, tweetContentId: 'secret' })).toEqual([]);
  });

  it('emits one attack step when the chain jumps ahead', () => {
    const prev = snap({ version: 3 });
    const next = snap({
      version: 8,
      attack: { initiatorId: 'p1', targetId: 'p2', total: 6, latest: 'attack_two' },
    });
    const events = planTableVisuals(prev, next);
    const attack = events.find((event) => event.kind === 'attack');
    expect(attack?.amount).toBe(2);
    expect(attack?.count).toBe(6);
    expect(attack?.label).toContain('+6');
    expect(events.filter((event) => event.kind === 'attack')).toHaveLength(1);
    expect(planTableVisuals(next, next)).toEqual([]);
  });

  it('updates a chain that returns to an earlier player without a second overlay id', () => {
    const prev = snap({
      version: 4,
      attack: { initiatorId: 'p1', targetId: 'p2', total: 2, latest: 'attack_two' },
    });
    const next = snap({
      version: 5,
      attack: { initiatorId: 'p1', targetId: 'p1', total: 6, latest: 'attack_four' },
    });
    const events = planTableVisuals(prev, next);
    expect(events.filter((event) => event.kind === 'attack')).toHaveLength(1);
    expect(pulseFrom(events)?.kind).toBe('viral');
    expect(pulseFrom(events)?.ids).toEqual(['p1']);
  });

  it('cancels the chain on Linç Savar and does not draw a penalty', () => {
    const prev = snap({
      version: 4,
      attack: { initiatorId: 'p1', targetId: 'p2', total: 4, latest: 'attack_four' },
    });
    const next = snap({ version: 5, lastEffect: 'shield' });
    const events = planTableVisuals(prev, next);
    expect(events.map((event) => event.kind)).toContain('defense');
    expect(events.some((event) => event.kind === 'draw')).toBe(false);
    expect(events.find((event) => event.kind === 'defense')?.label).toContain('iptal');
  });

  it('shows a face-down penalty draw for the attack target', () => {
    const prev = snap({
      version: 4,
      attack: { initiatorId: 'p1', targetId: 'p2', total: 2, latest: 'attack_two' },
      seats: [seat('p1', 5), seat('p2', 4), seat('p3', 6)],
    });
    const next = snap({
      version: 5,
      lastEffect: 'attack_two',
      seats: [seat('p1', 5), seat('p2', 6), seat('p3', 6)],
    });
    const draw = planTableVisuals(prev, next).find((event) => event.kind === 'draw');
    expect(draw).toMatchObject({ faceDown: true, playerId: 'p2', count: 2, shown: 2 });
    expect(draw?.label).toContain('Saldırı cezası');
    expect(JSON.stringify(draw)).not.toContain('comment_');
  });

  it('keeps private transfers face down and without card ids', () => {
    const prev = snap({ version: 3, seats: [seat('p1', 5), seat('p2', 3), seat('p3', 6)] });
    const dm = snap({
      version: 4,
      lastEffect: 'dm',
      seats: [seat('p1', 3), seat('p2', 5), seat('p3', 6)],
    });
    const exchange = planTableVisuals(prev, dm).find((event) => event.kind === 'exchange');
    expect(exchange).toMatchObject({ faceDown: true, playerId: 'p1', targetId: 'p2' });
    expect(JSON.stringify(exchange)).not.toContain('instance');

    const given = snap({
      version: 5,
      lastEffect: 'unfollow',
      seats: [seat('p1', 4), seat('p2', 4), seat('p3', 6)],
    });
    const transfer = planTableVisuals(dm, given).find((event) => event.kind === 'transfer');
    expect(transfer).toMatchObject({ faceDown: true, effect: 'unfollow' });
  });

  it('does not put hidden comment text on reveal, flood, or keyboard cues', () => {
    const secret = 'gizli-yorum-metni';
    const prev = snap({ version: 2, seats: [seat('p1'), seat('p2'), seat('p3')] });
    const next = snap({
      version: 3,
      phase: 'EVALUATION',
      lastEffect: 'keyboard',
      revealed: [{ playerId: 'p1', cards: [{ instanceId: 'c1', contentId: 'comment_009' }] }],
    });
    const events = planTableVisuals(prev, next);
    expect(JSON.stringify(events)).not.toContain(secret);
    expect(events.some((event) => event.kind === 'reveal')).toBe(true);
    expect(events.find((event) => event.effect === 'keyboard')?.label).toBe(
      'Klavye delikanlısı gönderildi.',
    );
  });

  it('names a retweet copy from public memory only', () => {
    const prev = snap({ version: 2, retweetMemory: 'attack_two' });
    const next = snap({ version: 3, lastEffect: 'retweet', retweetMemory: 'attack_two' });
    expect(planTableVisuals(prev, next).find((event) => event.effect === 'retweet')?.label).toBe(
      'Retweet: Linç.',
    );
  });

  it('distinguishes gündem from the ordinary next tweet', () => {
    const locked = snap({
      version: 2,
      seats: [{ ...seat('p1'), selectionStatus: 'locked' }, seat('p2'), seat('p3')],
    });
    const trend = snap({
      version: 3,
      tweetContentId: 't2',
      lastEffect: 'trend',
      seats: [seat('p1'), seat('p2'), seat('p3')],
    });
    expect(
      planTableVisuals(locked, trend).find((event) => event.kind === 'tweet')?.label,
    ).toContain('geri döndü');
    const later = snap({ version: 9, tweetContentId: 't3', lastEffect: 'trend' });
    expect(planTableVisuals(trend, later).find((event) => event.kind === 'tweet')?.label).toBe('');
  });

  it('reveals once, then stays quiet for the same evaluation', () => {
    const prev = snap({ version: 4 });
    const next = snap({ version: 5, phase: 'EVALUATION' });
    const first = planTableVisuals(prev, next);
    expect(first.some((event) => event.kind === 'reveal')).toBe(true);
    expect(planTableVisuals(next, { ...next, version: 5 })).toEqual([]);
  });

  it('resets on rematch and does not diff the finished match', () => {
    const finished = snap({
      version: 40,
      phase: 'FINISHED',
      attack: { initiatorId: 'p1', targetId: 'p2', total: 4, latest: 'attack_four' },
      winnerId: 'p1',
      tweetContentId: 'old',
    });
    const rematch = snap({ version: 1, phase: 'TURN', round: 1, tweetContentId: 'new' });
    expect(shouldResetSeen(finished, rematch)).toBe(true);
    expect(planTableVisuals(finished, rematch).map((event) => event.kind)).toEqual(['deal']);
    expect(emptyTransient()).toEqual({ flights: 0, deal: false, pulse: null });
  });

  it('deduplicates ids and drops a replay of the same deal', () => {
    const deal = planTableVisuals(
      snap({ version: 3, phase: 'FINISHED' }),
      snap({ version: 4, phase: 'TURN' }),
    );
    const first = acceptVisuals(new Set(), deal);
    const second = acceptVisuals(first.seen, deal);
    expect(first.fresh).toHaveLength(1);
    expect(second.fresh).toEqual([]);
  });

  it('caps a burst of draws instead of animating every card', () => {
    const seats = Array.from({ length: 10 }, (_, index) => seat(`p${index}`, 5));
    const grown = seats.map((item) => ({ ...item, handCount: 8 }));
    const events = planTableVisuals(
      snap({ version: 2, seats }),
      snap({ version: 3, seats: grown }),
    );
    expect(events.length).toBeLessThanOrEqual(8);
    expect(events.every((event) => event.faceDown)).toBe(true);
    expect(soundsToPlay(events.flatMap((event) => (event.sound ? [event.sound] : [])))).toEqual([
      'draw',
    ]);
  });

  it('keeps status, last call, placement, and winner cues singular', () => {
    const prev = snap({ version: 6 });
    const next = snap({
      version: 7,
      winnerId: 'p2',
      winningCommentId: 'c9',
      statuses: [{ playerId: 'p1', type: 'verified' }],
      seats: [
        seat('p1'),
        { ...seat('p2'), lastCall: 'called', status: 'finished', rank: 1 },
        seat('p3'),
      ],
    });
    const events = planTableVisuals(prev, next);
    expect(events.filter((event) => event.kind === 'status')).toHaveLength(1);
    expect(events.filter((event) => event.kind === 'last-call')).toHaveLength(1);
    expect(events.filter((event) => event.kind === 'placement')).toHaveLength(1);
    expect(primaryLabel(events)).toBe('Tur kazananı belli.');
    expect(
      planTableVisuals(next, { ...next, version: 8 }).some((event) => event.kind === 'status'),
    ).toBe(false);
  });
});

describe('deal plan', () => {
  it('staggers a small room and batches a 16 player room inside 600–1200ms', () => {
    const small = planDeal(3, 0);
    const large = planDeal(16, 2);
    expect(small.cards).toHaveLength(18);
    expect(small.representative).toBe(false);
    expect(small.durationMs).toBeGreaterThanOrEqual(600);
    expect(small.durationMs).toBeLessThanOrEqual(1200);
    expect(large.cards).toHaveLength(16);
    expect(large.cards.length).toBeLessThan(96);
    expect(large.representative).toBe(true);
    expect(large.durationMs).toBeGreaterThanOrEqual(600);
    expect(large.durationMs).toBeLessThanOrEqual(1200);
    expect(large.cards.every((card) => card.badge === '6')).toBe(true);
    expect(large.cards.filter((card) => card.local)).toHaveLength(1);
    expect(large.cards.find((card) => card.local)?.playerIndex).toBe(2);
  });
});

describe('presentation helpers', () => {
  it('skips flights when motion is off but keeps the label', () => {
    const events = planTableVisuals(
      snap({ version: 1 }),
      snap({ version: 2, lastEffect: 'reverse', direction: -1 }),
    );
    expect(primaryLabel(events)).toBe('Yön ters.');
    expect(flightEvents(events, false)).toEqual([]);
    expect(flightEvents(events, true)).toEqual(events);
  });

  it('reads a winning comment only after it was revealed', () => {
    const entries = [{ playerId: 'p1', cards: [{ instanceId: 'c1', contentId: 'comment_004' }] }];
    expect(publicWinningContent(entries, 'p1', 'c1')).toBe('comment_004');
    expect(publicWinningContent(entries, 'p1', 'hidden')).toBeNull();
    expect(publicWinningContent([], 'p1', 'c1')).toBeNull();
  });

  it('formats the server countdown only while the call is open', () => {
    expect(callCountdownLabel(true, 7)).toBe('7 sn');
    expect(callCountdownLabel(false, 7)).toBeNull();
    expect(callCountdownLabel(true, null)).toBeNull();
  });

  it('describes a successful report without a card identity', () => {
    const event: VisualEvent = reportVisual('p2', 9);
    expect(event).toMatchObject({ faceDown: true, count: 2, targetId: 'p2' });
    expect(event.label).toContain('2 kart');
    const again = acceptVisuals(new Set([event.id]), [event]);
    expect(again.fresh).toEqual([]);
  });
});
