import type { SpecialEffectId } from '@son-yorum/engine';

/** Short effect text. Counts come from the content catalog, not from this map. */
export const CARD_DETAILS: Record<SpecialEffectId, string> = {
  attack_two: 'Hedefe +2 kart çektirir. Hedef kabul eder, Linç veya Viral oldu ile yönlendirir ya da Linç Savar oynar.',
  attack_four: 'Hedefe +4 kart çektirir. Linç ile aynı zincire girer. Retweet bunu kopyalayamaz.',
  shield: 'Açık saldırı zincirinin tamamını iptal eder. Aktif kart limitinin dışındadır. Retweet bunu kopyalayamaz.',
  block: 'Hedef sonraki tur özel kart penceresini, yorum seçimini ve Topluluk notu penceresini atlar. Saldırıya hedef olabilir ve savunma yapabilir.',
  edit: 'Elindeki iki kartı atar, yerine iki kart çekersin.',
  dm: 'Hedefle rastgele birer kart takas edilir. İkinizin de elinde en az bir kart olmalıdır.',
  trend: 'Ortadaki tweeti değiştirir. Özel kart sırasında oynanır.',
  keyboard: 'Yorum seçerken kendi metnini yazarsın, en fazla 200 karakter. Kaybedersen 1 kart çekersin.',
  pin: 'Seçimle birlikte gizlice oynanır ve limit dışıdır. Turu kazanırsan elinden bir kart daha atarsın.',
  shadow: 'Hedef sonraki tur Linç Savar ve zincir yönlendirmesi dışında özel kart oynayamaz. Çekme ve takas serbesttir.',
  retweet: 'Bu tur açık oynanan son özel kartın etkisini kopyalar. Viral oldu, Linç Savar ve Retweet kopyalanamaz.',
  unfollow: 'Seçtiğin bir kartı başka bir oyuncuya verirsin.',
  hacked: 'Hedefle bütün elleri değiştirirsin.',
  note: 'Açıklanmış bir yorumu değiştirir. Hedef gizlice yeni yorum seçer; yoksa eski yorum kalır.',
  verified: 'Sonraki tur seni hedefli olumsuz kartlardan korur. Kart hedefte kalır, komut reddedilir.',
  reverse: 'Sıra yönünü kalıcı olarak tersine çevirir. Yeni bir tur açmaz ve kart hakkını yenilemez.',
  flood: 'İki yorumla tek yarışmaya girersin. Kazanırsan ikisi de gider; kaybedersen ikisi de yenilenir.',
};
