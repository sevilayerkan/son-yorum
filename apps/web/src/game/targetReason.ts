import type { SpecialEffectId } from '@son-yorum/engine';
import { t } from '../i18n';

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
  if (facts.status !== 'active') return t('Bu oyuncu artık hedef olamaz.');
  if (facts.disconnected) return t('Bağlantısı yok.');
  if (facts.verified) return t('Mavi tik bu tweette hedefli kartları durdurur.');
  if (effect === 'dm' && facts.handCount === 0) return t('Elinde kart yok.');
  if (effect === 'note' && facts.selectionStatus !== 'locked') return t('Kilitli yorumu yok.');
  if (effect === 'block' && facts.blocked) return t('Zaten engelli.');
  if (effect === 'shadow' && facts.shadowBanned) return t('Zaten gölge ban.');
  return t('Bu kart için seçilemez.');
}
