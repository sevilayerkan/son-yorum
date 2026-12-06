import type { PrivateGameView } from '@son-yorum/engine';

export interface SelectionDraftState {
  comments: string[];
  keyboardText: string;
  useKeyboard: boolean;
  floodId: string | null;
  pinId: string | null;
}

const emptyDraft = (): SelectionDraftState => ({
  comments: [],
  keyboardText: '',
  useKeyboard: false,
  floodId: null,
  pinId: null,
});

/** Rebuilds local controls from the authoritative private selection without inventing card ids. */
export function selectionDraftFromServer(
  selection: PrivateGameView['selection'],
  handIds: ReadonlySet<string>,
): SelectionDraftState {
  if (selection === null) return emptyDraft();
  const keyboard =
    selection.keyboard !== null && handIds.has(selection.keyboard.instanceId)
      ? selection.keyboard
      : null;
  return {
    comments: selection.commentIds.filter((id) => handIds.has(id)),
    keyboardText: keyboard?.text ?? '',
    useKeyboard: keyboard !== null,
    floodId:
      selection.floodId !== null && handIds.has(selection.floodId) ? selection.floodId : null,
    pinId: selection.pinId !== null && handIds.has(selection.pinId) ? selection.pinId : null,
  };
}

/** Removes stale references while preserving an unsent local draft that is still in the hand. */
export function pruneSelectionDraft(
  draft: SelectionDraftState,
  handIds: ReadonlySet<string>,
  hasKeyboardCard: boolean,
): SelectionDraftState {
  return {
    comments: draft.comments.filter((id) => handIds.has(id)),
    keyboardText: draft.keyboardText,
    useKeyboard: draft.useKeyboard && hasKeyboardCard,
    floodId: draft.floodId !== null && handIds.has(draft.floodId) ? draft.floodId : null,
    pinId: draft.pinId !== null && handIds.has(draft.pinId) ? draft.pinId : null,
  };
}
