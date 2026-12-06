import { FEEDBACK_RETENTION_DAYS } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function ChangelogPage() {
  return (
    <SiteLayout>
      <main>
        <PageTitle title="Sürüm notları" lede="Geliştirme sürümü. Henüz yayın numarası yok." />
        <article className="rounded-xl border border-neutral-800 p-4">
          <h2 className="font-semibold">Şu ana kadar</h2>
          <ul className="mt-3 list-disc pl-5 text-neutral-300">
            <li>17 özel kart, saldırı zinciri, takas ve Son Yorum.</li>
            <li>Oda, onaylı katılım, yeniden bağlanma, süreler ve geç katılım.</li>
            <li>Lobi, oyun masası ve sıralama ekranı.</li>
            <li>
              Kurallar, kartlar ve iletişim formu. Mesajlar e-postaya gitmez;{' '}
              {FEEDBACK_RETENTION_DAYS} gün sonra silinir.
            </li>
            <li>100 tweet ve 240 yorum taslak olarak desteye girdi. İnceleme sürüyor.</li>
          </ul>
        </article>
      </main>
    </SiteLayout>
  );
}
