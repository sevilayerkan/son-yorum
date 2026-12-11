export type AttackStep =
  { type: 'extend' } | { type: 'accept'; total: number } | { type: 'shield' } | { type: 'drop' };

export interface AttackFold {
  openCards: number;
  chains: number;
  lengthSum: number;
  penaltySum: number;
  accepted: number;
  shielded: number;
}

/**
 * Folds one room's attack events onto the chain that is still open.
 * A drop (the chain was discarded without a resolution) resets the open chain
 * and does not enter the averages.
 */
export function foldAttack(openCards: number, steps: readonly AttackStep[]): AttackFold {
  let open = Math.max(0, openCards);
  const folded: AttackFold = {
    openCards: open,
    chains: 0,
    lengthSum: 0,
    penaltySum: 0,
    accepted: 0,
    shielded: 0,
  };
  for (const step of steps) {
    if (step.type === 'extend') {
      open += 1;
      continue;
    }
    if (step.type === 'drop') {
      open = 0;
      continue;
    }
    const length = Math.max(open, 1);
    folded.chains += 1;
    folded.lengthSum += length;
    if (step.type === 'accept') {
      folded.accepted += 1;
      folded.penaltySum += Math.max(0, step.total);
    } else {
      folded.shielded += 1;
    }
    open = 0;
  }
  folded.openCards = open;
  return folded;
}
