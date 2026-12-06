import { SPECIAL_EFFECT_IDS, type SpecialEffectId } from '@son-yorum/engine';

/** Color is never the only signal. Every family also has a Turkish label. */
export type CardFamily = 'comment' | 'attack' | 'defense' | 'utility';

const ATTACK: ReadonlySet<SpecialEffectId> = new Set(['attack_two', 'attack_four']);
const DEFENSE: ReadonlySet<SpecialEffectId> = new Set(['shield', 'verified']);

export const FAMILY_LABEL: Record<CardFamily, string> = {
  comment: 'Yorum',
  attack: 'Saldırı',
  defense: 'Savunma',
  utility: 'Araç',
};

export function cardFamily(kind: 'comment' | 'special', effectId?: SpecialEffectId): CardFamily {
  if (kind === 'comment') return 'comment';
  if (effectId !== undefined && ATTACK.has(effectId)) return 'attack';
  if (effectId !== undefined && DEFENSE.has(effectId)) return 'defense';
  return 'utility';
}

/** Short face text. The full effect stays in the card's accessible name. */
export const CARD_BLURB: Record<SpecialEffectId, string> = {
  attack_two: '+2 çektirir',
  attack_four: '+4 çektirir',
  shield: 'Zinciri iptal eder',
  block: 'Sonraki turu atlatır',
  edit: 'İki kartı değiştirir',
  dm: 'Rastgele kart takası',
  trend: 'Tweeti değiştirir',
  keyboard: 'Kendi yorumunu yaz',
  pin: 'Kazanınca ek at',
  shadow: 'Özel kartı keser',
  retweet: 'Son etkiyi kopyalar',
  unfollow: 'Bir kart verir',
  hacked: 'Elleri değiştirir',
  note: 'Yorumu değiştirir',
  verified: 'Seni korur',
  reverse: 'Yönü çevirir',
  flood: 'İki yorumla gir',
};

/** One mark per special. Comment cards share the comment mark. */
export function cardMarkId(kind: 'comment' | 'special', effectId?: SpecialEffectId): string {
  if (kind === 'special' && effectId !== undefined && SPECIAL_EFFECT_IDS.includes(effectId))
    return effectId;
  return 'comment';
}
