import { describe, expect, it } from 'vitest';
import { feelCues, type PublicSnap } from './feel.js';

function snap(overrides: Partial<PublicSnap> = {}): PublicSnap {
  return {
    version: 2,
    phase: 'SPECIAL_TURNS',
    tweetContentId: 't1',
    direction: 1,
    attackTotal: null,
    winnerId: null,
    lastEffect: null,
    ...overrides,
  };
}

describe('feelCues', () => {
  it('stays quiet on the first snapshot and on a repeated version', () => {
    const next = snap();
    expect(feelCues(null, next)).toEqual([]);
    expect(feelCues(next, { ...next, tweetContentId: 't2' })).toEqual([]);
  });

  it('emits one cue for the latest public change, not the history before it', () => {
    const prev = snap({ version: 3, phase: 'COMMENT_SELECTION' });
    const next = snap({
      version: 9,
      phase: 'DISCUSSION',
      tweetContentId: 't2',
      direction: -1,
      attackTotal: 4,
      winnerId: 'p1',
      lastEffect: 'trend',
    });
    expect(feelCues(prev, next)).toEqual([
      'tweet',
      'direction',
      'attack',
      'reveal',
      'winner',
      'play',
    ]);
    expect(feelCues(next, next)).toEqual([]);
  });
});
