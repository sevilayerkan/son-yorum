import { DEVELOPER_SITE } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function AboutPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-neutral-300">
        <PageTitle
          title="Hakkında"
          lede="Son Yorum!, ortak bir tweetin altına en iyi yorumu seçmeye çalışan bir kart oyunudur."
        />
        <p>
          Aynı masadaki arkadaşlarla oynanır. Hesap, sıralama ligi ve uygulama içi ödeme yoktur.
        </p>
        <p>
          Arayüz React ve TypeScript, oyun kuralları sunucudaki saf bir motor, bağlantı Socket.IO,
          kayıtlar PostgreSQL üzerindedir.
        </p>
        <p>
          <a className="underline" href={DEVELOPER_SITE}>
            Geliştirici sitesi
          </a>
        </p>
      </main>
    </SiteLayout>
  );
}
