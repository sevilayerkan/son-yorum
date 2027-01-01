import { PageTitle, SiteLayout } from '../site/SiteLayout';

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: 'Son Yorum kaç kişiyle oynanabilir?',
    a: 'Bir odaya en az 2, en fazla 16 oyuncu katılabilir. Oda kodunu paylaşarak arkadaşlarını çağırabilirsin.',
  },
  {
    q: 'Hesap oluşturmam gerekiyor mu?',
    a: 'Hayır. Takma adınla oda oluşturabilir veya mevcut bir odaya katılabilirsin. Oda kodu yeter.',
  },
  {
    q: 'Tek başıma oynayabilir miyim?',
    a: 'Evet. Tek oyunculu masada bot sayısı, zorluk ve bot hızını seçerek oynarsın. Kazanan yorumu yine sen seçersin.',
  },
  {
    q: 'Kazanan yorum nasıl belirlenir?',
    a: 'Yorumlar birlikte açıldığında oda sahibi tam bir kazanan seçer. Oda sahibi lobide Oylama seçtiyse oyuncular oy verir; eşitlikte oda sahibi seçer. Tek yorum kaldıysa kendiliğinden kazanır.',
  },
  {
    q: 'Bağlantım koparsa ne olur?',
    a: 'Aynı sekmeden yeniden bağlanarak odana dönebilirsin. Bağlantısı kopan oyuncu masada görünür. Tek oyunculu masada bir insan kopunca botlar bekler.',
  },
  {
    q: 'Tema seçimim diğer oyuncuları etkiler mi?',
    a: 'Hayır. Tema, ses ve yılbaşı süsleri yalnız senin ekranındadır. Başka bir oyuncunun görünümünü değiştirmez.',
  },
  {
    q: 'Süre var mı?',
    a: 'Varsayılan süreler sınırsızdır; yalnızca normal sıra ayarlanmasa da en fazla 2 dakika sürer, sonra otomatik kart çekilir. Oda sahibi lobide normal sıra, saldırı yanıtı, değerlendirme ve oylama süresi koyabilir.',
  },
  {
    q: 'Kaç kartla başlıyoruz?',
    a: 'Varsayılan başlangıç eli 5 yorum ve 1 özel karttır. Oda sahibi lobide, tek oyunculuda ise sen, yorum kartı sayısını 3 ile 8 arasında seçebilirsin. Oyuna sonradan katılan da aynı sayıda kart alır.',
  },
  {
    q: 'Kaynak kodu açık mı?',
    a: 'Evet, kod GitHub’da herkese açık. Şimdilik pull request kabul edemiyorum; hata ve önerilerini GitHub Issues bölümüne ya da iletişim formuna yazabilirsin, hepsini inceleyeceğim.',
  },
  {
    q: 'Başkası elimi görür mü?',
    a: 'Hayır. Diğer oyuncular ve oda sahibi yalnız kart sayını görür. Kilitlenmemiş yorumun gizli kalır.',
  },
  {
    q: 'Oyun başladıktan sonra katılabilir miyim?',
    a: 'Oda sahibi onaylarsa sonraki turda katılırsın. İlk derece verilince geç katılım kapanır.',
  },
  {
    q: 'Önerdiğim tweet desteye girer mi?',
    a: 'Hayır. İletişim formundaki içerik önerisi kendiliğinden desteye eklenmez.',
  },
  {
    q: 'Tweet ve yorumlar kesin mi?',
    a: 'Katalogda 164 tweet ve 472 yorum vardır. Her maç bunlardan 240 yorum ile 60 özel kart kullanır. Beğenmediğin metni iletişim formundan yazabilirsin; kendiliğinden değişmez.',
  },
];

export function FaqPage() {
  return (
    <SiteLayout>
      <main>
        <PageTitle
          title="Merak edilenler"
          lede="Oyun, odalar ve kartlarla ilgili sıkça sorulan sorular."
        />
        <div className="flex flex-col gap-3">
          {QUESTIONS.map((item) => (
            <details key={item.q} className="rounded-xl border border-border bg-surface p-4">
              <summary className="cursor-pointer font-semibold">{item.q}</summary>
              <p className="mt-3 text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </main>
    </SiteLayout>
  );
}
