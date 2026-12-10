import type { SpecialEffectId } from '@son-yorum/engine';

export interface TargetFacts {
  status: string;
  handCount: number;
  selectionStatus: string | null;
  disconnected: boolean;
  verified: boolean;
  blocked: boolean;
  shadowBanned: boolean;
}

/**
 * Why a publicly known player cannot be chosen.
 * Call this only for ids the server left out of the legal target list.
 */
export function unavailableTargetReason(
  facts: TargetFacts,
  effect: SpecialEffectId | null,
): string {
  if (facts.status !== 'active') return 'Bu oyuncu artık hedef olamaz.';
  if (facts.disconnected) return 'Bağlantısı yok.';
  if (facts.verified) return 'Mavi tik bu tweette hedefli kartları durdurur.';
  if (effect === 'dm' && facts.handCount === 0) return 'Elinde kart yok.';
  if (effect === 'note' && facts.selectionStatus !== 'locked') return 'Kilitli yorumu yok.';
  if (effect === 'block' && facts.blocked) return 'Zaten engelli.';
  if (effect === 'shadow' && facts.shadowBanned) return 'Zaten gölge ban.';
  return 'Bu kart için seçilemez.';
}
