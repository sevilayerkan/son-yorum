import type { EvaluationMode, Phase } from '@son-yorum/engine';
import { t } from '../../i18n';

export interface PhaseNoticeCopy {
  title: string;
  body: string;
}

/** Short guide for the phase that is open. Not a second rules page. */
export function phaseNotice(phase: Phase, mode: EvaluationMode = 'host'): PhaseNoticeCopy | null {
  if (phase === 'TURN') {
    return {
      title: t('Sıra'),
      body: t(
        'Sıra sende ise bir kart oyna veya bir kart çek. Çektiğin kartı oynayabilir ya da elde tutup sırayı bitirebilirsin. Yorumun, herkes yollayana kadar gizli kalır.',
      ),
    };
  }
  if (phase === 'EVALUATION' && mode === 'vote') {
    return {
      title: t('Oylama'),
      body: t(
        'Yorumlar açıldı. Her oyuncu bir yoruma oy verir; oy değiştirilemez. Eşitlikte oda sahibi seçer.',
      ),
    };
  }
  if (phase === 'EVALUATION') {
    return {
      title: t('Değerlendirme'),
      body: t('Yorumlar açıldı. Kazanan yorumu seç. Süre dolunca seçim kendiliğinden yapılmaz.'),
    };
  }
  if (phase === 'PIN_BONUS') {
    return {
      title: t('Başa sabitle'),
      body: t('Kazanan elinden bir kart daha atar. Bu kartın etkisi yoktur.'),
    };
  }
  return null;
}
