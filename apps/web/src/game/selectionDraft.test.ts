import { describe, expect, it } from 'vitest';
import { pruneSelectionDraft, selectionDraftFromServer } from './selectionDraft.js';

describe('selection draft reconciliation', () => {
  it('clears an invalidated authoritative submission', () => {
    expect(
      selectionDraftFromServer(
        { commentIds: [], keyboard: null, floodId: null, pinId: null },
        new Set(['comment-1']),
      ),
    ).toEqual({
      comments: [],
      keyboardText: '',
      useKeyboard: false,
      floodId: null,
      pinId: null,
    });
  });

  it('restores only authoritative cards still present in the private hand', () => {
    expect(
      selectionDraftFromServer(
        {
          commentIds: ['comment-1', 'missing'],
          keyboard: null,
          floodId: 'flood-1',
          pinId: 'missing-pin',
        },
        new Set(['comment-1', 'flood-1']),
      ),
    ).toMatchObject({ comments: ['comment-1'], floodId: 'flood-1', pinId: null });
  });

  it('prunes stale local cards without discarding a valid unsent draft', () => {
    expect(
      pruneSelectionDraft(
        {
          comments: ['comment-1', 'missing'],
          keyboardText: 'Taslak',
          useKeyboard: true,
          floodId: 'missing-flood',
          pinId: 'pin-1',
        },
        new Set(['comment-1', 'pin-1']),
        false,
      ),
    ).toEqual({
      comments: ['comment-1'],
      keyboardText: 'Taslak',
      useKeyboard: false,
      floodId: null,
      pinId: 'pin-1',
    });
  });
});
