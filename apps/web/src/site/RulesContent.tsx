const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: 'Hızlı başlangıç',
    points: [
      '2–16 kişi. Hesap yok; takma ad ve oda kodu yeterli. Her katılımı oda sahibi onaylar.',
      'Herkese 5 yorum ve 1 özel kart dağıtılır. Ortada bir tweet vardır. İlk oyuncu rastgele seçilir.',
      'Oyun sıra sıra ilerler. Oda sahibi başkasının elini ve kilitlenmemiş yorumunu göremez.',
    ],
  },
  {
    title: 'Kart türleri',
    points: [
      'Hamle kartları sıran gelince oynanır: Engelle, Edit, DM kutusu, Gündem değişti, Gölge ban, Takipten çık, Hesap çalındı, Topluluk notu, Mavi tik ve U dönüşü.',
      'Linç Savar yalnız açık bir saldırıya cevap verir ve bütün zinciri iptal eder.',
      'Mavi tik hem hamle hem reaksiyondur. Saldırıya cevap olarak oynarsan seni korur ve cezanın tamamını sıradaki uygun oyuncuya geçirir.',
      'Yorum destek kartları yorumunla birlikte oynanır: Klavye delikanlısı, Başa sabitle ve Flood.',
      'Linç ve Viral oldu hem normal hamle hem reaksiyondur. Hedef kabul eder, üstüne ekler veya başka oyuncuya yönlendirir.',
      'Retweet, kopyaladığı etkinin kategorisini alır. Saldırı kopyaladıysa reaksiyon da olabilir.',
    ],
  },
  {
    title: 'Sıra',
    points: [
      'Sıran geldiğinde bir kart oynarsın ya da bir kart çekersin. Çektiğin kartı hemen oynayabilir veya elde tutup sırayı bitirebilirsin.',
      'Yorumunu yollayan oyuncu normal sırayı pas geçer. Yine de saldırıya cevap verebilir ve hedef olabilir.',
      'Herkes yorumunu gönderince yorumlar birlikte açılır. Tek yorum varsa kendiliğinden kazanır. Yoksa oda sahibi birini seçer; süre dolunca kazanan kendiliğinden seçilmez.',
      'Lobide Oylama seçildiyse herkes bir yoruma gizlice oy verir; kendi yorumuna da verebilirsin. Oy değiştirilemez. En çok oyu alan kazanır. Eşitlikte oda sahibi eşit yorumlardan birini seçer.',
      'Kazananın yorumu atılır ve yerine kart gelmez. Seçilmeyenler gönderdikleri yorum kadar kart çeker. Sonra yeni bir gönderi açılır.',
      'Son kartını oynayınca sıradaki dereceyi alırsın. Masada tek rakip kalınca oyun biter.',
    ],
  },
  {
    title: 'Saldırılar',
    points: [
      'Linç +2, Viral oldu +4 çektirir. Hedef kabul eder, başka birine yönlendirir, Linç Savar ya da Mavi tik oynar.',
      'Mavi tik cezayı artırmadan ve iptal etmeden, sıra yönünde korunmayan ve hâlâ oynayan ilk oyuncuya geçirir. Böyle biri yoksa zincir iptal olur.',
      'Linç Savar bütün zinciri iptal eder ve Retweet hafızasını değiştirmez. Kabul edilen zincir son saldırı türünü hafızaya yazar.',
      'Retweet son geçerli etkiyi kopyalar. Kendini kopyalamaz. Viral oldu kopyalanabilir.',
    ],
  },
  {
    title: 'Son Yorum',
    points: [
      'Elinde tam 1 kart kaldığında 10 saniyelik Son Yorum süresi başlar. Bu süre sıradan bağımsızdır.',
      'Süre bitmeden Son Yorum dersen ihbar edilemezsin. Süre bitince başkası bir kez +2 çektirebilir. Yanlış ihbarın cezası yoktur.',
      'Son kartını oynaman ihbarı kapatır. Başkası elini 1 karta indirirse bu kendiliğinden Son Yorum sayılmaz.',
    ],
  },
  {
    title: 'Ev kuralları',
    points: [
      'Normal sıra, saldırı yanıtı ve değerlendirme süreleri lobide ayarlanır. Varsayılan sınırsızdır. Oyun başlayınca kilitlenir.',
      'Hedef, Edit ve Başa sabitle seçimi 15 saniyedir. Klavye delikanlısı 90 saniye ve en fazla 280 karakterdir.',
      'Bağlantı kopunca 30 saniye beklenir. İki kişiden az bağlı rakip kalırsa oyun durur. Oda sahibi 30 saniye sonra devredilir.',
    ],
  },
];

export function RulesContent() {
  return (
    <div className="flex flex-col gap-8">
      {SECTIONS.map((section) => (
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
