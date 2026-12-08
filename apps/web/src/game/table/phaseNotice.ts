import type { Phase } from '@son-yorum/engine';

export interface PhaseNoticeCopy {
  title: string;
  body: string;
}

/** Short guide for the phase that is open. Not a second rules page. */
export function phaseNotice(phase: Phase): PhaseNoticeCopy | null {
  if (phase === 'TURN') {
    return {
      title: 'Sıra',
      body: 'Sıra sende ise bir kart oyna veya bir kart çek. Çektiğin kartı oynayabilir ya da elde tutup sırayı bitirebilirsin. Yorumun, herkes yollayana kadar gizli kalır.',
    };
  }
  if (phase === 'EVALUATION') {
    return {
      title: 'Değerlendirme',
      body: 'Yorumlar açıldı. Oda sahibi kazanan yorumu seçer. Süre dolunca seçim kendiliğinden yapılmaz.',
    };
  }
  if (phase === 'PIN_BONUS') {
    return {
      title: 'Başa sabitle',
      body: 'Kazanan elinden bir kart daha atar. Bu kartın etkisi yoktur.',
    };
  }
  return null;
}
