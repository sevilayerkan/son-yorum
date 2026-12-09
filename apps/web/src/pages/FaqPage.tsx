import { PageTitle, SiteLayout } from '../site/SiteLayout';

const QUESTIONS: { q: string; a: string }[] = [
  { q: 'Üyelik gerekir mi?', a: 'Hayır. Takma ad ve oda kodu yeter.' },
  { q: 'Kaç kişi oynar?', a: 'En az 2, en fazla 16.' },
  {
    q: 'Süre var mı?',
    a: 'Varsayılan sınırsızdır. Oda sahibi lobide süre koyabilir. Tartışma süresi dolunca kararı yine sahip verir.',
  },
  {
    q: 'Başkası elimi görür mü?',
    a: 'Hayır. Diğerleri yalnız kart sayını görür. Blöf serbesttir.',
  },
  {
    q: 'Geç katılabilir miyim?',
    a: 'Oda sahibi onaylarsa sonraki turda katılırsın. İlk derece verilince geç katılım kapanır.',
  },
  {
    q: 'Önerdiğim tweet desteye girer mi?',
    a: 'Hayır. İletişim formundaki içerik önerisi kendiliğinden desteye eklenmez.',
  },
  {
    q: 'Tweet ve yorumlar kesin mi?',
    a: 'Katalogda 156 tweet ve 427 yorum vardır. Her maç bunlardan 240 yorum ile 60 özel kart kullanır. Beğenmediğin metni iletişim formundan yazabilirsin; kendiliğinden değişmez.',
  },
];

export function FaqPage() {
  return (
    <SiteLayout>
      <main>
        <PageTitle title="Sık sorulan sorular" />
        <div className="flex flex-col gap-3">
          {QUESTIONS.map((item) => (
            <details key={item.q} className="rounded-xl border border-neutral-800 p-4">
              <summary className="cursor-pointer font-semibold">{item.q}</summary>
              <p className="mt-3 text-neutral-300">{item.a}</p>
            </details>
          ))}
        </div>
      </main>
    </SiteLayout>
  );
}
