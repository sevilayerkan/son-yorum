import { FEEDBACK_RETENTION_DAYS } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';
import { t } from '../i18n';

export function ChangelogPage() {
  return (
    <SiteLayout>
      <main>
        <PageTitle
          title={t('Sürüm notları')}
          lede={t('Geliştirme sürümü. Henüz yayın numarası yok.')}
        />
        <article className="rounded-xl border border-border p-4">
          <h2 className="font-semibold">{t('Şu ana kadar')}</h2>
          <ul className="mt-3 list-disc pl-5 text-muted">
            <li>{t('17 özel kart, saldırı zinciri, takas ve Son Yorum.')}</li>
            <li>{t('Oda, onaylı katılım, yeniden bağlanma, süreler ve geç katılım.')}</li>
            <li>{t('Lobi, oyun masası ve sıralama ekranı.')}</li>
            <li>
              {t('Kurallar, kartlar ve iletişim formu. Mesajlar e-postaya gitmez;')}{' '}
              {FEEDBACK_RETENTION_DAYS} {t('gün sonra silinir.')}
            </li>
            <li>
              {t('Arayüz Türkçe ya da İngilizce kullanılabilir; destenin dili lobide seçilir.')}
            </li>
            <li>
              {t('Başlangıç elindeki yorum kartı sayısı lobide 3 ile 8 arasında seçilebilir.')}
            </li>
            <li>
              {t(
                'Türkçe deste 164 tweet ve 86’sı caps 558 yorum, İngilizce deste 100 tweet ve 288 yorumdur. Her maç 240 yorum ile 60 özel kart kullanır.',
              )}
            </li>
          </ul>
        </article>
      </main>
    </SiteLayout>
  );
}
