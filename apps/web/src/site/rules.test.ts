import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardText } from '../game/content';
import { EXAMPLE_COMMENTS, EXAMPLE_TWEET_ID, SHOWCASE_CARDS } from '../pages/RulesPage';
import { clickIsOnBackdrop } from '../game/table/dialogBackdrop';
import { RULE_SECTIONS } from './RulesContent';

const rules = RULE_SECTIONS.flatMap((section) => section.points).join('\n');
const page = readFileSync(new URL('../pages/RulesPage.tsx', import.meta.url), 'utf8');
const content = readFileSync(new URL('./RulesContent.tsx', import.meta.url), 'utf8');

describe('detailed rules', () => {
  it('keeps every rule the previous page covered', () => {
    for (const fact of [
      '2 ile 16 kişi',
      'Hesap açman gerekmez',
      'Odaya katılmak isteyen herkesi oda sahibi onaylar',
      '5 yorum kartı ve 1 özel kart',
      'kimin başlayacağı rastgele belirlenir',
      'Oda sahibi dahil kimse başkasının elini ve henüz açılmamış yorumunu göremez',
      'Hamle kartlarını sıran geldiğinde oynarsın',
      'Engelle, Edit, DM kutusu, Gündem değişti, Gölge ban, Takipten çık, Hesap çalındı, Topluluk notu, Mavi tik ve U dönüşü',
      'saldırıyı bütün cezalarıyla birlikte iptal eder',
      'Mavi tik hem hamle hem de reaksiyon kartıdır',
      'cezanın tamamını sıradaki uygun oyuncuya aktarır',
      'Flood iki, Başa sabitle bir yorum kartıyla birlikte oynanır',
      'Klavye delikanlısı ile yorumunu kendin yazarsın',
      'Linç ve Viral oldu hem hamle hem de reaksiyon kartıdır',
      'Retweet, kopyaladığı kartın türüne bürünür',
      'saldırıya cevap olarak da oynanabilir',
      'Çektiğin kartı hemen oynayabilir ya da elinde tutup sıranı bitirebilirsin',
      'Yorumunu gönderen oyuncunun sırası, o tweet bitene kadar atlanır',
      'Yine de saldırılara cevap verebilir ve saldırı hedefi olabilir',
      'Yalnızca tek yorum varsa o yorum kendiliğinden kazanır',
      'Süre dolunca kazanan kendiliğinden seçilmez',
      'Verilen oy değiştirilemez',
      'Oylar eşitse oda sahibi, eşit oy alan yorumlardan birini seçer',
      'Kazananın yorum kartı atılır ve yerine yenisi gelmez',
      'Kazanamayanlar gönderdikleri yorum kadar kart çeker',
      'ilk sıra, hâlâ oyundaysa kazananındır',
      'Elindeki son kartı oynayınca oyunu bitirirsin',
      'ilk bitiren birinci',
      'Oyunda tek kişi kalınca oyun sona erer',
      'Linç 2, Viral oldu 4 kart çektirir',
      'sıra yönünde korunmayan ve hâlâ oyunda olan ilk oyuncuya aktarır',
      'Böyle biri yoksa saldırı iptal olur',
      'Retweet’in kopyalayacağı kartı değiştirmez',
      'son oynanan saldırı kartı Retweet’in kopyalayacağı kart olur',
      'Kendini kopyalayamaz; Viral oldu ise kopyalanabilir',
      '10 saniyelik Son Yorum süresi',
      'oyun sırasından bağımsız',
      'ihbar edilemezsin',
      'bir kez ihbar edip 2 kart çektirebilir',
      'Yanlış ihbar edene ceza verilmez',
      'Son kartını oynadığında ihbar hakkı kapanır',
      'Başka bir oyuncunun kartı yüzünden tek kartın kalsa da',
      'Varsayılan olarak bunlarda süre sınırı yoktur',
      'normal sıra ayarlanmasa da en fazla 2 dakika sürer',
      'Süre dolunca otomatik kart çekilir ve sıra geçer',
      'Oyun başladıktan sonra süreler değiştirilemez',
      'Hedef seçmek, Edit ve Başa sabitle için 15 saniyen olur',
      'Klavye delikanlısı ile yorum yazmak için 90 saniyen vardır',
      'en fazla 280 karakter',
      'Bağlantısı kopan oyuncu 30 saniye beklenir',
      'Bağlı rakip sayısı ikinin altına düşerse oyun duraklar',
      '30 saniye içinde dönmezse sahiplik başka bir oyuncuya geçer',
    ]) {
      expect(rules, fact).toContain(fact);
    }
  });

  it('reflects the current V1 evaluation, voting and last-card rules', () => {
    for (const fact of [
      'iki yöntemde de geçerlidir',
      'en az 3 bağlı oyuncu',
      'Oyun sırasında oyuncu sayısı azalsa da oylama devam eder',
      'Oda sahibi ve kartlarını bitirmiş oyuncular dahil herkesin bir oy hakkı vardır',
      'kendi yorumuna da oy verebilirsin',
      'Botlar ve odaya katılmak için onay bekleyenler oy kullanmaz',
      'yalnızca kaç kişinin oy verdiği görünür',
      'kimin hangi yoruma oy verdiği hiç gösterilmez',
      'Kimse oy vermezse kazananı oda sahibi seçer',
      'oylama sürerken geri dönerse oyunu kullanabilir',
      'Oyun duraklatıldığında oy verilemez',
      'Flood ile gönderilen iki yorum ayrı ayrı yarışır',
      'değerlendirme ve oylama süreleri lobide ayarlanır',
      'Oylama süresi dolunca o ana kadar verilen oylar sayılır',
      'Elindeki son kartsa saldırı olmadan da oynayıp oyunu bitirebilirsin',
      'oyundan ayrılan oyuncunun yorumu ve verdiği oy yarışmada kalır',
    ]) {
      expect(rules, fact).toContain(fact);
    }
  });

  it('avoids the old shorthand', () => {
    for (const shorthand of ['+2', '+4', 'zincir', 'hafıza', 'derece', 'Ev kuralları', 'yalnız ']) {
      expect(rules, shorthand).not.toContain(shorthand);
    }
    expect(RULE_SECTIONS.map((section) => section.title)).toEqual([
      'Hızlı başlangıç',
      'Kart türleri',
      'Sıra',
      'Değerlendirme ve oylama',
      'Saldırılar',
      'Son Yorum',
      'Süreler ve bağlantı',
    ]);
  });

  it('renders each section as a native, closed disclosure', () => {
    expect(content).toContain('<details');
    expect(content).toContain('<summary');
    expect(content).not.toContain(' open');
    expect(content).toContain('focus-visible:outline-accent');
    expect(content).toContain('motion-reduce:transition-none');
  });
});

describe('how to play page', () => {
  it('uses real catalog content for the example round', () => {
    expect(cardText(EXAMPLE_TWEET_ID)).not.toBe(EXAMPLE_TWEET_ID);
    expect(EXAMPLE_COMMENTS).toHaveLength(3);
    for (const entry of EXAMPLE_COMMENTS) {
      expect(cardText(entry.contentId)).not.toBe(entry.contentId);
    }
    expect(EXAMPLE_COMMENTS.filter((entry) => entry.winner)).toHaveLength(1);
  });

  it('shows Linç, Linç Savar and Gündem değişti with the card component', () => {
    expect(SHOWCASE_CARDS.map((card) => card.effectId)).toEqual(['attack_two', 'shield', 'trend']);
    expect(page).toContain('<CardFace');
    expect(page).toContain('<TweetPost');
  });

  it('has the hero, four steps, both judging modes, Son Yorum, the Cards link and the rules', () => {
    // One title element, an h1 on the page and an h2 in the in-game dialog.
    expect(page.match(/<Title /g)).toHaveLength(1);
    expect(page).not.toContain('<h1');
    for (const title of [
      'Kartlarını al',
      'Sıran gelince oyna',
      'Kazanan yorumu belirle',
      'Kartlarını ilk sen bitir',
    ]) {
      expect(page).toContain(`title: '${title}'`);
    }
    expect(page).toContain('Oda sahibi seçer');
    expect(page).toContain("{t('Oylama')}<");
    expect(page).toContain('Yalnızca tek yorum varsa');
    expect(page).toContain('Dört adımda oyunu öğren');
    expect(page).toContain('Tek kartın mı kaldı? “Son Yorum!” de');
    expect(page).not.toContain('dereceyi alır');
    expect(page).toContain('to="/cards"');
    expect(page).toContain('<RulesAccordions />');
    expect(page).toContain('aria-hidden="true"');
  });

  it('shows the same How to Play content in the in-game rules dialog', () => {
    const play = readFileSync(new URL('../pages/PlayPage.tsx', import.meta.url), 'utf8');
    expect(play).toContain('<HowToPlayContent inGame />');
    expect(play).toContain('aria-labelledby="rules-title"');
    expect(play).toContain('clickIsOnBackdrop(');
    expect(page).toContain('<HowToPlayContent />');
    // In the game the title is a dialog heading, room creation is hidden and links open a new tab.
    expect(page).toContain("const Title = inGame ? 'h2' : 'h1';");
    expect(page).toContain('{inGame ? null : (');
    expect(page).toContain("target: '_blank'");
    expect(content).toContain('RULE_SECTIONS.map');
  });
});

describe('clickIsOnBackdrop', () => {
  const box = { left: 100, top: 50, right: 500, bottom: 650 };

  it('closes only for a click on the dialog outside its box', () => {
    expect(clickIsOnBackdrop(true, { x: 20, y: 300 }, box)).toBe(true);
    expect(clickIsOnBackdrop(true, { x: 300, y: 700 }, box)).toBe(true);
    expect(clickIsOnBackdrop(true, { x: 300, y: 300 }, box)).toBe(false);
  });

  it('ignores clicks that land on the dialog content', () => {
    expect(clickIsOnBackdrop(false, { x: 20, y: 300 }, box)).toBe(false);
    expect(clickIsOnBackdrop(false, { x: 0, y: 0 }, box)).toBe(false);
  });
});
