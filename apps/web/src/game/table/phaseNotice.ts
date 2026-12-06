import type { Phase } from '@son-yorum/engine';

export interface PhaseNoticeCopy {
  title: string;
  body: string;
}

/** Short guide shown once when a hand phase opens. Not a rule change. */
export function phaseNotice(
  phase: Phase,
  options?: { hasSpecial?: boolean },
): PhaseNoticeCopy | null {
  if (phase === 'SPECIAL_TURNS') {
    return {
      title: 'Joker',
      body:
        options?.hasSpecial === false
          ? 'Elinde mor kart yok. Çekmek zorunda değilsin. Yeşil yoruma bas veya Pas geç.'
          : 'Mor kart ve yeşil yorum elden atılır. Sıra yok; istediğin karta bas. Yorum gizli kalır. Mor kart oynamayacaksan Pas. Çekmek zorunlu değil.',
    };
  }
  if (phase === 'COMMENT_SELECTION') {
    return {
      title: 'Yorum seç',
      body: 'Özel kartlar bitti. Yorumunu henüz atmadıysan yeşil karta bas, ya da yorum pas geç.',
    };
  }
  return null;
}
