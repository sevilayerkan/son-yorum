import type { Phase, SpecialEffectId } from '@son-yorum/engine';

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

const REVEALED = new Set<Phase>(['NOTE_WINDOW', 'DISCUSSION']);

/**
 * Cues for the step from the previous public snapshot to the next.
 * The first snapshot and a repeated version produce nothing, so a reconnect does not replay history.
 */
export function feelCues(prev: PublicSnap | null, next: PublicSnap): FeelCue[] {
  if (prev === null || next.version <= prev.version) return [];
  const cues: FeelCue[] = [];
  if (prev.phase !== 'SPECIAL_TURNS' && next.phase === 'SPECIAL_TURNS') cues.push('deal');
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
      return 'Kartlar dağıtıldı.';
    case 'tweet':
      return 'Gündem değişti.';
    case 'direction':
      return 'Yön değişti.';
    case 'attack':
      return 'Saldırı.';
    case 'reveal':
      return 'Yorumlar açıldı.';
    case 'winner':
      return 'Tur kazananı belli.';
    case 'draw':
      return 'Kart çekildi.';
    case 'play':
      return 'Kart oynandı.';
  }
}
