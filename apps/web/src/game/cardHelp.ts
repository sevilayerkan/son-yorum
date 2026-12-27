import type { SpecialEffectId } from '@son-yorum/engine';
import { effectName } from './labels';
import { CARD_DETAILS, cardCategory } from '../site/cardDetails';

export function unavailableReason(input: {
  because: 'comment-not-now' | 'keyboard-on' | 'special-not-now';
  myTurn: boolean;
  locked: boolean;
  shadowed: boolean;
  alreadyVerified: boolean;
  effectId?: SpecialEffectId | undefined;
  retweetEmpty: boolean;
}): string {
  if (input.because === 'keyboard-on') return 'Klavye açıkken bu kart seçilmez.';
  if (input.because === 'comment-not-now') {
    if (input.locked) return 'Yorumun bu tweet için kilitli.';
    if (!input.myTurn) return 'Sıra sende değil.';
    return 'Yorum kartı bu aşamada oynanmaz.';
  }
  if (input.shadowed) return 'Gölge ban bu tweette bu kartı engelliyor.';
  if (input.effectId === 'retweet' && input.retweetEmpty) {
    return 'Kopyalanacak bir etki yok. Son kartınsa yine de bitirebilirsin.';
  }
  if (input.effectId === 'flood') return 'Flood için elde en az iki yorum gerekir.';
  if (input.effectId === 'pin') return 'Başa sabitle için elde en az bir yorum gerekir.';
  if (input.effectId === 'verified' && input.alreadyVerified)
    return 'Mavi tik bu tweette zaten sende.';
  if (!input.myTurn) return 'Sıra sende değil.';
  return 'Bu kart şu anda oynanamaz.';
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
    return `Yorum. ${input.unavailable ?? 'Bu kartı yollarsın.'}`;
  }
  const effectId = input.effectId;
  if (effectId === undefined) return input.title;
  const parts = [`${input.title}. ${cardCategory(effectId)}.`, CARD_DETAILS[effectId]];
  if (effectId === 'retweet') {
    if (input.copiedEffect === null) {
      parts.push('Şu an kopyalanacak bir etki yok.');
    } else {
      parts.push(
        `Şu an kopyalanan etki: ${effectName(input.copiedEffect)}. Kategori: ${cardCategory(input.copiedEffect)}.`,
      );
    }
  }
  if (input.unavailable !== null) parts.push(input.unavailable);
  return parts.join(' ');
}

/** Help for the open special on the discard pile. It is public, so the full text is shown. */
export function pileCardHelp(effectId: SpecialEffectId): string {
  return `Son açık kart: ${effectName(effectId)}. ${cardCategory(effectId)}. ${CARD_DETAILS[effectId]}`;
}
