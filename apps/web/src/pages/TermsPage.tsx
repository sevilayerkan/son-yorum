import { PageTitle, SiteLayout } from '../site/SiteLayout';
import { t } from '../i18n';

export function TermsPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-muted">
        <PageTitle
          title={t('Kullanım koşulları')}
          lede={t('Bu sayfa oyunun bugünkü halini tarif eder. Onaylanmış bir sözleşme değildir.')}
        />
        <p>
          {t(
            'Oyun arkadaş grubu içindir. Oda sahibi kimi alacağına, sürelere ve kazananın kim olduğuna karar verir.',
          )}
        </p>
        <p>{t('Takma adın odada görünür. Başkasının elini uygulama göstermez.')}</p>
        <p>
          {t(
            'Tweet ve yorumlar oynanabilir taslak destedir. Özel kart adları katalogdaki kartlardır.',
          )}
        </p>
        <p>{t('İletişim formuna yazdığın öneri kendiliğinden desteye eklenmez.')}</p>
      </main>
    </SiteLayout>
  );
}
