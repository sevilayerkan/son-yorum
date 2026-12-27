import type { SpecialEffectId } from '@son-yorum/engine';

/** Effects that need a target or extra cards before the server will accept the play. */
export const CHOOSER_EFFECTS: ReadonlySet<SpecialEffectId> = new Set([
  'attack_two',
  'attack_four',
  'block',
  'dm',
  'shadow',
  'unfollow',
  'hacked',
  'note',
  'edit',
]);

export type CardAction =
  | { kind: 'play-special'; needsChooser: boolean }
  | { kind: 'play-comment' }
  | { kind: 'toggle-comment' }
  | { kind: 'exchange' }
  | { kind: 'pin-discard' }
  | { kind: 'reselect' }
  | { kind: 'redirect' }
  | { kind: 'shield' }
  | { kind: 'verify' }
  | { kind: 'ignore'; because: 'comment-not-now' | 'keyboard-on' | 'special-not-now' };

export interface CardClick {
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
  /** True when the server currently allows this special to be played. */
  playable: boolean;
  /** Effect after Retweet is resolved, or null when the card cannot be played. */
  resolvedEffect: SpecialEffectId | null;
  selecting: boolean;
  /** Flood needs two comments, so a single tap must not submit. */
  multiComment: boolean;
  /** Keyboard replaces the comment, so comment taps are not plays. */
  keyboardOn: boolean;
  exchangeOn: boolean;
  pinDiscard: boolean;
  reselectComment: boolean;
  respondAttack: boolean;
}

/** What a hand tap should do. A comment tap during selection plays that card. */
export function interpretCardClick(click: CardClick): CardAction {
  if (click.exchangeOn && click.kind === 'special') return { kind: 'exchange' };
  if (click.pinDiscard) return { kind: 'pin-discard' };
  if (click.reselectComment && click.kind === 'comment') return { kind: 'reselect' };
  if (
    click.respondAttack &&
    (click.effectId === 'attack_two' || click.effectId === 'attack_four')
  ) {
    return { kind: 'redirect' };
  }
  if (click.respondAttack && click.effectId === 'shield') return { kind: 'shield' };
  if (click.respondAttack && click.effectId === 'verified') return { kind: 'verify' };
  if (click.playable && click.resolvedEffect !== null) {
    return { kind: 'play-special', needsChooser: CHOOSER_EFFECTS.has(click.resolvedEffect) };
  }
  if (click.selecting && click.kind === 'comment' && !click.keyboardOn) {
    return click.multiComment ? { kind: 'toggle-comment' } : { kind: 'play-comment' };
  }
  if (click.kind === 'comment') {
    return { kind: 'ignore', because: click.keyboardOn ? 'keyboard-on' : 'comment-not-now' };
  }
  return { kind: 'ignore', because: 'special-not-now' };
}

/**
 * The redirect picker belongs to one open attack. It closes when the card leaves the hand
 * or when this player can no longer answer an attack (the attack resolved or moved on).
 */
export function keptRedirectId(
  current: string | null,
  handIds: ReadonlySet<string>,
  allowedActions: readonly string[],
): string | null {
  if (current === null || !handIds.has(current)) return null;
  return allowedActions.includes('respondAttack') ? current : null;
}
