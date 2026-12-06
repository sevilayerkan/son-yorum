const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: 'Hızlı başlangıç',
    points: [
      '2–16 kişi. Hesap yok; takma ad ve oda kodu yeterli. Her katılımı oda sahibi onaylar.',
      'Herkese 5 yorum ve 1 özel kart dağıtılır. Ortada bir tweet vardır.',
      'Oda sahibi oyunu başlatır, kazananı işaretler ve turu ilerletir. Başkasının elini göremez.',
    ],
  },
  {
    title: 'Tur',
    points: [
      'Tweet açılır. Mor özel kart ve yeşil yorum elden, aynı anda atılır. Sıra yok. Yorum gizli kalır. Mor kart oynamayacaksan pas geçersin. Turda bir aktif özel kart hakkın vardır.',
      'Herkes özel kartını oynayınca veya pas geçince, yorumunu atmamış olanlar seçer. Klavye delikanlısı, Flood ve Başa sabitle yorumla birlikte gizlice oynanır.',
      'Yorumlar isimleriyle açılır. Elinde Topluluk notu olan varsa, o kart için ayrı bir oyna/geç sırası gelir.',
      'Grup sesli tartışır. Oda sahibi kazananı seçer veya kazanan yok der.',
      'Kazananın yorumu atılır, yerine kart gelmez. Kaybedenler oynadıkları yorum kadar kart çeker. Kazanan yoksa oynanan yorumların hepsi yenilenir.',
      'Tur başına bir kez kart çekebilir veya bir özel kartı takas edebilirsin. Çekme destesi biterse atık karışır; eldeki ve masadaki kartlar karışıma girmez.',
    ],
  },
  {
    title: 'Saldırılar',
    points: [
      'Linç +2, Viral oldu +4 çektirir. Yalnızca o anki hedef yanıtlar: kabul, başka birine yönlendirme veya Linç Savar.',
      'Kendine, oyunu bitirmiş birine veya Mavi tik korumasındaki birine yönlendiremezsin. Zincir önceki hedefe dönebilir.',
      'Linç Savar bütün zinciri iptal eder. Etmezse son hedef toplamı çeker.',
    ],
  },
  {
    title: 'Son Yorum',
    points: [
      'Elinde ve masada bekleyen kartlarınla birlikte tam 1 kartın kaldığında Son Yorum demen gerekir.',
      'Demeden önce bir sonraki aşamaya geçilirse, doğru ihbar sana +2 çektirir. Yanlış ihbar edene +2 çektirir.',
      'Elin boşalınca o anda derece alırsın ve seyirci olursun; artık hedef seçilemezsin. Son aktif oyuncu kalınca oyun biter.',
    ],
  },
  {
    title: 'Ev kuralları',
    points: [
      'Süreler varsayılan olarak sınırsızdır. Oda sahibi lobide özel kart, yorum seçimi, saldırı yanıtı ve tartışma sürelerini ayarlayabilir.',
      'Tartışma süresi dolunca oyun kendi kendine ilerlemez; kararı oda sahibi verir.',
      'Geç katılım sahip onayından sonra sonraki turda olur. İlk derece verilince kapanır.',
      'Kopan oyuncu elini korur. 30 saniye sonra sırası otomatik pas geçer; sahip koptuysa yetki devredilir. Herkes koparsa oda durur.',
      'Ayrılan oyuncu sıralamada en sonda yer alır. Rövanşı oda sahibi, aynı ayarlarla başlatır.',
    ],
  },
];

export function RulesContent() {
  return (
    <div className="flex flex-col gap-8">
      {SECTIONS.map((section) => (
        <section key={section.title}>
          <h2 className="mb-3 text-xl font-semibold">{section.title}</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-neutral-300">
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
