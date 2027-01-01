import type { SpecialEffectId } from '@son-yorum/engine';
import { t } from '../i18n';

/** Category shown beside the effect. Retweet inherits the copied effect at the table. */
export function cardCategory(effectId: SpecialEffectId): string {
  if (effectId === 'attack_two' || effectId === 'attack_four' || effectId === 'verified')
    return t('Hamle ve reaksiyon');
  if (effectId === 'shield') return t('Reaksiyon');
  if (effectId === 'keyboard' || effectId === 'pin' || effectId === 'flood')
    return t('Yorum desteği');
  if (effectId === 'retweet') return t('Kopyalanan kartın kategorisi');
  return t('Hamle');
}

/** Short effect text. Counts come from the content catalog, not from this map. */
export const CARD_DETAILS: Record<SpecialEffectId, string> = {
  attack_two: 'Hedefe +2 çektirir. Hedef kabul eder, üstüne ekler veya Linç Savar oynar.',
  attack_four: 'Hedefe +4 çektirir. Linç ile aynı zincire girer ve Retweet ile kopyalanabilir.',
  shield: 'Açık saldırı zincirinin tamamını iptal eder. Kalıcı Retweet hafızasını değiştirmez.',
  block:
    'Hedefin sonraki normal sırasını bir kez atlatır. Tepkileri engellemez. Tweet değişince de durur.',
  edit: 'Elindeki en fazla iki kartı atar, aynı sayıda kart çekersin. Son kartınsa çekmezsin.',
  dm: 'Hedefle rastgele birer kart değişir. Kilitli yorumlar karışmaz. Son kartınsa takas olmaz.',
  trend:
    'Yeni tweete geçilir. Kilitli yorumlar aktif oyunculara döner. Mavi tik ve gölge ban silinir.',
  keyboard: 'Kendi yorumunu yazarsın, en fazla 280 karakter. Kaybedersen 1 kart çekersin.',
  pin: 'Bir yorumla birlikte oynanır. O yorum kazanırsa elinden etkisiz bir kart daha atarsın.',
  shadow: 'Bu tweette hedefin normal özel kart ve yorum desteği oynayamaz. Tepkiler serbesttir.',
  retweet:
    'Son çözülen özel etkiyi kopyalar. Kendini kopyalamaz. Saldırı zincirinde o anki saldırıyı kopyalar.',
  unfollow: 'Elindeki bir kartı hedefe verirsin. Son kartınsa verme yapılmaz.',
  hacked: 'Kalan eller değişir. Kilitli yorumlar yerinde kalır. Son kartınsa takas olmaz.',
  note: 'Hedefin kilitli yorumunu geri verir ve onu yeniden sıraya sokar.',
  verified:
    'Bu tweette hedefli özel kartlar sana işlemez. Saldırıya cevap olarak oynarsan cezanın tamamı sıradaki uygun oyuncuya geçer; uygun kimse yoksa zincir iptal olur. Son Yorum ihbarını durdurmaz.',
  reverse: 'Sıra yönünü çevirir. Tam iki rakip varsa bir kişiyi de atlatır.',
  flood:
    'İki yorum ayrı ayrı yarışır. Biri kazanırsa ikisi de gider. İkisi de kaybederse iki kart çekersin.',
};
