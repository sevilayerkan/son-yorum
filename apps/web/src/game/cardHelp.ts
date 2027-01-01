import type { SpecialEffectId } from '@son-yorum/engine';
import { effectName } from './labels';
import { CARD_DETAILS, cardCategory } from '../site/cardDetails';
import { t } from '../i18n';

export function unavailableReason(input: {
  because: 'comment-not-now' | 'keyboard-on' | 'special-not-now';
  myTurn: boolean;
  locked: boolean;
  shadowed: boolean;
  alreadyVerified: boolean;
  effectId?: SpecialEffectId | undefined;
  retweetEmpty: boolean;
}): string {
  if (input.because === 'keyboard-on') return t('Klavye açıkken bu kart seçilmez.');
  if (input.because === 'comment-not-now') {
    if (input.locked) return t('Yorumun bu tweet için kilitli.');
    if (!input.myTurn) return t('Sıra sende değil.');
    return t('Yorum kartı bu aşamada oynanmaz.');
  }
  if (input.shadowed) return t('Gölge ban bu tweette bu kartı engelliyor.');
  if (input.effectId === 'retweet' && input.retweetEmpty) {
    return t('Kopyalanacak bir etki yok. Son kartınsa yine de bitirebilirsin.');
  }
  if (input.effectId === 'flood') return t('Flood için elde en az iki yorum gerekir.');
  if (input.effectId === 'pin') return t('Başa sabitle için elde en az bir yorum gerekir.');
  if (input.effectId === 'verified' && input.alreadyVerified)
    return t('Mavi tik bu tweette zaten sende.');
  if (!input.myTurn) return t('Sıra sende değil.');
  return t('Bu kart şu anda oynanamaz.');
}

/** Help that sits outside the card face. */
export function cardHelpText(input: {
  kind: 'comment' | 'special';
  title: string;
  effectId?: SpecialEffectId | undefined;
  copiedEffect: SpecialEffectId | null;
  unavailable: string | null;
}): string {
  if (input.kind === 'comment') {
    return t('Yorum. {0}', input.unavailable ?? t('Bu kartı yollarsın.'));
  }
  const effectId = input.effectId;
  if (effectId === undefined) return input.title;
  const parts = [`${input.title}. ${cardCategory(effectId)}.`, t(CARD_DETAILS[effectId])];
  if (effectId === 'retweet') {
    if (input.copiedEffect === null) {
      parts.push(t('Şu an kopyalanacak bir etki yok.'));
    } else {
      parts.push(
        t(
          'Şu an kopyalanan etki: {0}. Kategori: {1}.',
          effectName(input.copiedEffect),
          cardCategory(input.copiedEffect),
        ),
      );
    }
  }
  if (input.unavailable !== null) parts.push(input.unavailable);
  return parts.join(' ');
}

/** Help for the open special on the discard pile. It is public, so the full text is shown. */
export function pileCardHelp(effectId: SpecialEffectId): string {
  return t(
    'Son açık kart: {0}. {1}. {2}',
    effectName(effectId),
    cardCategory(effectId),
    t(CARD_DETAILS[effectId]),
  );
}
