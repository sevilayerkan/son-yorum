import type { RevealedCommentEntry } from '@son-yorum/engine';

export interface WinnerPickSummary {
  playerName: string;
  commentNumber: number | null;
  text: string;
}

/** The selected instance, including which Flood comment it is. */
export function describeWinnerPick(
  entries: readonly RevealedCommentEntry[],
  instanceId: string,
  nameOf: (id: string) => string,
  textOf: (contentId: string) => string,
): WinnerPickSummary | null {
  for (const entry of entries) {
    if (entry.keyboardId === instanceId) {
      return {
        playerName: nameOf(entry.playerId),
        commentNumber: null,
        text: entry.keyboardText ?? '',
      };
    }
    const index = entry.cards.findIndex((card) => card.instanceId === instanceId);
    const card = index >= 0 ? entry.cards[index] : undefined;
    if (card === undefined) continue;
    return {
      playerName: nameOf(entry.playerId),
      commentNumber: entry.flood ? index + 1 : null,
      text: textOf(card.contentId),
    };
  }
  return null;
}
