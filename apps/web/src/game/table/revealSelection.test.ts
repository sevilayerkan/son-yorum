import { describe, expect, it } from 'vitest';
import type { RevealedCommentEntry } from '@son-yorum/engine';
import { describeWinnerPick } from './revealSelection';

const entries: RevealedCommentEntry[] = [
  {
    playerId: 'ece',
    cards: [
      { instanceId: 'a', contentId: 'comment-a' },
      { instanceId: 'b', contentId: 'comment-b' },
    ],
    keyboardText: null,
    keyboardId: null,
    flood: true,
    pinned: false,
  },
  {
    playerId: 'ada',
    cards: [{ instanceId: 'c', contentId: 'comment-c' }],
    keyboardText: null,
    keyboardId: null,
    flood: false,
    pinned: false,
  },
];

const nameOf = (id: string): string => (id === 'ece' ? 'Ece' : 'Ada');
const textOf = (id: string): string => id;

describe('describeWinnerPick', () => {
  it('names the exact Flood comment', () => {
    expect(describeWinnerPick(entries, 'b', nameOf, textOf)).toEqual({
      playerName: 'Ece',
      commentNumber: 2,
      text: 'comment-b',
    });
  });

  it('omits a comment number for a normal submission', () => {
    expect(describeWinnerPick(entries, 'c', nameOf, textOf)?.commentNumber).toBeNull();
  });

  it('ignores an unknown instance', () => {
    expect(describeWinnerPick(entries, 'missing', nameOf, textOf)).toBeNull();
  });
});
