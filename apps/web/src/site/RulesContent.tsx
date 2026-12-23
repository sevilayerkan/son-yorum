export interface RuleSection {
  title: string;
  points: string[];
}

/** The detailed rules. The How to Play page and the in-game rules dialog both read this list. */
export const RULE_SECTIONS: RuleSection[] = [
  {
    title: 'Hızlı başlangıç',
    points: [
      'Oyun 2 ile 16 kişi arasında oynanır. Hesap açman gerekmez; bir takma ad ve oda kodu yeter. Odaya katılmak isteyen herkesi oda sahibi onaylar.',
      'Her oyuncuya 5 yorum kartı ve 1 özel kart dağıtılır. Ortaya bir tweet açılır. Oyuna kimin başlayacağı rastgele belirlenir.',
      'Oyuncular sırayla oynar. Oda sahibi dahil kimse başkasının elini ve henüz açılmamış yorumunu göremez.',
    ],
  },
  {
    title: 'Kart türleri',
    points: [
      'Hamle kartlarını sıran geldiğinde oynarsın: Engelle, Edit, DM kutusu, Gündem değişti, Gölge ban, Takipten çık, Hesap çalındı, Topluluk notu, Mavi tik ve U dönüşü.',
      'Linç Savar, sana gelen bir saldırıya cevap olarak oynanır ve saldırıyı bütün cezalarıyla birlikte iptal eder. Elindeki son kartsa saldırı olmadan da oynayıp oyunu bitirebilirsin; bu durumda bir etkisi olmaz.',
      'Mavi tik hem hamle hem de reaksiyon kartıdır. Saldırıya cevap olarak oynarsan seni korur ve cezanın tamamını sıradaki uygun oyuncuya aktarır.',
      'Yorum destek kartları yorum gönderirken kullanılır: Flood iki, Başa sabitle bir yorum kartıyla birlikte oynanır. Klavye delikanlısı ile yorumunu kendin yazarsın.',
      'Linç ve Viral oldu hem hamle hem de reaksiyon kartıdır. Saldırının hedefi cezayı kabul edebilir ya da üstüne ekleyip başka bir oyuncuya aktarabilir.',
      'Retweet, kopyaladığı kartın türüne bürünür. Bir saldırı kartını kopyaladıysa saldırıya cevap olarak da oynanabilir.',
    ],
  },
  {
    title: 'Sıra',
    points: [
      'Sıran geldiğinde bir kart oynarsın ya da desteden bir kart çekersin. Çektiğin kartı hemen oynayabilir ya da elinde tutup sıranı bitirebilirsin.',
      'Yorumunu gönderen oyuncunun sırası, o tweet bitene kadar atlanır. Yine de saldırılara cevap verebilir ve saldırı hedefi olabilir.',
      'Elindeki son kartı oynayınca oyunu bitirirsin; ilk bitiren birinci, sonraki ikinci olur. Oyunda tek kişi kalınca oyun sona erer.',
    ],
  },
  {
    title: 'Değerlendirme ve oylama',
    points: [
      'Herkes yorumunu gönderince bütün yorumlar, kimin yazdığıyla birlikte aynı anda açılır. Açılmadan önce oda sahibi dahil kimse yorumları göremez.',
      'Yalnızca tek yorum varsa o yorum kendiliğinden kazanır. Bu kural iki yöntemde de geçerlidir.',
      'Oda sahibi seçer (varsayılan): Oda sahibi açılan yorumlardan birini kazanan olarak seçer; kendi yorumunu da seçebilir. Süre dolunca kazanan kendiliğinden seçilmez.',
      'Oylama: Oda sahibi oylamayı lobide açar. Oyun başlarken odada en az 3 bağlı oyuncu olmalıdır. Oyun sırasında oyuncu sayısı azalsa da oylama devam eder.',
      'Oda sahibi ve kartlarını bitirmiş oyuncular dahil herkesin bir oy hakkı vardır; kendi yorumuna da oy verebilirsin. Verilen oy değiştirilemez. Botlar ve odaya katılmak için onay bekleyenler oy kullanmaz.',
      'Oylama sürerken yalnızca kaç kişinin oy verdiği görünür. Oylama bitince her yorumun aldığı oy sayısı açıklanır; kimin hangi yoruma oy verdiği hiç gösterilmez.',
      'En çok oyu alan yorum kazanır. Oylar eşitse oda sahibi, eşit oy alan yorumlardan birini seçer. Kimse oy vermezse kazananı oda sahibi seçer.',
      'Bağlantısı kopan ve henüz oy vermemiş oyuncu beklenmez; oylama sürerken geri dönerse oyunu kullanabilir. Oyun duraklatıldığında oy verilemez.',
      'Flood ile gönderilen iki yorum ayrı ayrı yarışır.',
      'Kazananın yorum kartı atılır ve yerine yenisi gelmez. Kazanamayanlar gönderdikleri yorum kadar kart çeker. Ardından yeni bir tweet açılır; ilk sıra, hâlâ oyundaysa kazananındır.',
    ],
  },
  {
    title: 'Saldırılar',
    points: [
      'Linç 2, Viral oldu 4 kart çektirir. Hedef cezayı kabul edebilir, başka birine aktarabilir ya da Linç Savar veya Mavi tik oynayabilir.',
      'Mavi tik cezayı artırmadan ya da iptal etmeden, sıra yönünde korunmayan ve hâlâ oyunda olan ilk oyuncuya aktarır. Böyle biri yoksa saldırı iptal olur.',
      'Linç Savar saldırının tamamını iptal eder ve Retweet’in kopyalayacağı kartı değiştirmez. Saldırı kabul edilirse, son oynanan saldırı kartı Retweet’in kopyalayacağı kart olur.',
      'Retweet, son geçerli özel kartın etkisini kopyalar. Kendini kopyalayamaz; Viral oldu ise kopyalanabilir.',
    ],
  },
  {
    title: 'Son Yorum',
    points: [
      'Elinde tek kart kaldığında 10 saniyelik Son Yorum süresi başlar. Bu süre oyun sırasından bağımsız işler.',
      'Süre dolmadan “Son Yorum!” dersen ihbar edilemezsin. Süre dolunca başka bir oyuncu seni bir kez ihbar edip 2 kart çektirebilir. Yanlış ihbar edene ceza verilmez.',
      'Son kartını oynadığında ihbar hakkı kapanır. Başka bir oyuncunun kartı yüzünden tek kartın kalsa da “Son Yorum!” demen gerekir.',
    ],
  },
  {
    title: 'Süreler ve bağlantı',
    points: [
      'Normal sıra, saldırıya cevap, değerlendirme ve oylama süreleri lobide ayarlanır. Varsayılan olarak hiçbirinde süre sınırı yoktur; oyun başladıktan sonra süreler değiştirilemez. Oylama süresi dolunca o ana kadar verilen oylar sayılır.',
      'Hedef seçmek, Edit ve Başa sabitle için 15 saniyen olur. Klavye delikanlısı ile yorum yazmak için 90 saniyen vardır; yorum en fazla 280 karakter olabilir.',
      'Bağlantısı kopan oyuncu 30 saniye beklenir. Bağlı rakip sayısı ikinin altına düşerse oyun duraklar. Oda sahibinin bağlantısı 30 saniye içinde dönmezse sahiplik başka bir oyuncuya geçer.',
      'Yorumlar açıldıktan sonra oyundan ayrılan oyuncunun yorumu ve verdiği oy yarışmada kalır.',
    ],
  },
];

/** Plain list, used by the in-game rules dialog. */
export function RulesContent() {
  return (
    <div className="flex flex-col gap-8">
      {RULE_SECTIONS.map((section) => (
        <section key={section.title}>
          <h2 className="mb-3 text-xl font-bold">{section.title}</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The same rules as native disclosure widgets: keyboard and screen-reader friendly, closed by default. */
export function RulesAccordions() {
  return (
    <div className="flex flex-col gap-2">
      {RULE_SECTIONS.map((section) => (
        <details key={section.title} className="group rounded-xl border border-border bg-surface">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
            <span>{section.title}</span>
            <span
              aria-hidden="true"
              className="text-xl leading-none text-muted transition-transform group-open:rotate-45 motion-reduce:transition-none"
            >
              +
            </span>
          </summary>
          <ul className="list-disc space-y-2 pr-4 pb-4 pl-9 text-sm leading-6">
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
