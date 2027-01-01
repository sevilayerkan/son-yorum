import type { Phase, SpecialEffectId } from '@son-yorum/engine';
import { t } from '../../i18n';

export interface PublicSnap {
  version: number;
  phase: Phase;
  tweetContentId: string | null;
  direction: 1 | -1;
  attackTotal: number | null;
  winnerId: string | null;
  lastEffect: SpecialEffectId | null;
}

export type FeelCue =
  'deal' | 'tweet' | 'direction' | 'attack' | 'reveal' | 'winner' | 'draw' | 'play';

const REVEALED = new Set<Phase>(['EVALUATION', 'PIN_BONUS']);

/**
 * Cues for the step from the previous public snapshot to the next.
 * The first snapshot and a repeated version produce nothing, so a reconnect does not replay history.
 */
export function feelCues(prev: PublicSnap | null, next: PublicSnap): FeelCue[] {
  if (prev === null || next.version <= prev.version) return [];
  const cues: FeelCue[] = [];
  if (prev.phase === 'FINISHED' && next.phase === 'TURN') cues.push('deal');
  if (next.tweetContentId !== null && next.tweetContentId !== prev.tweetContentId)
    cues.push('tweet');
  if (next.direction !== prev.direction) cues.push('direction');
  if ((next.attackTotal ?? 0) > (prev.attackTotal ?? 0)) cues.push('attack');
  if (!REVEALED.has(prev.phase) && REVEALED.has(next.phase)) cues.push('reveal');
  if (next.winnerId !== null && next.winnerId !== prev.winnerId) cues.push('winner');
  if (next.lastEffect !== null && next.lastEffect !== prev.lastEffect) cues.push('play');
  return cues;
}

export function cueLabel(cue: FeelCue): string {
  switch (cue) {
    case 'deal':
      return t('Kartlar dağıtıldı.');
    case 'tweet':
      return t('Gündem değişti.');
    case 'direction':
      return t('Yön değişti.');
    case 'attack':
      return t('Saldırı.');
    case 'reveal':
      return t('Yorumlar açıldı.');
    case 'winner':
      return t('Tur kazananı belli.');
    case 'draw':
      return t('Kart çekildi.');
    case 'play':
      return t('Kart oynandı.');
  }
}
