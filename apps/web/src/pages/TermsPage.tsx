import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function TermsPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-neutral-300">
        <PageTitle
          title="Kullanım koşulları"
          lede="Bu sayfa oyunun bugünkü halini tarif eder. Onaylanmış bir sözleşme değildir."
        />
        <p>
          Oyun arkadaş grubu içindir. Oda sahibi kimi alacağına, sürelere ve kazananın kim olduğuna
          karar verir.
        </p>
        <p>Takma adın odada görünür. Başkasının elini uygulama göstermez.</p>
        <p>
          Tweet ve yorumlar oynanabilir taslak destedir. Özel kart adları katalogdaki kartlardır.
        </p>
        <p>İletişim formuna yazdığın öneri kendiliğinden desteye eklenmez.</p>
      </main>
    </SiteLayout>
  );
}
