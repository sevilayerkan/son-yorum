import { DEVELOPER_EMAIL, DEVELOPER_SITE, FEEDBACK_RETENTION_DAYS } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function PrivacyPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-neutral-300">
        <PageTitle
          title="Gizlilik"
          lede="Bu sayfa yazılımın bugün ne sakladığını anlatır. Onaylanmış bir gizlilik metni değildir."
        />
        <p>Hesap açılmaz. Odadaki takma adın o odadaki herkese görünür.</p>
        <p>
          Tarayıcı, oda kodu ve yeniden bağlanma anahtarını yalnızca bu sekmenin oturum deposunda
          tutar. Sunucu anahtarın kendisini değil, SHA-256 özetini saklar.
        </p>
        <p>
          Oyun durumu veritabanındaki oda kaydındadır. Odadaki herkes koptuğunda kayıt 2 saat sonra
          silinir. Bilinçli ayrılınca elin o oyundan düşer.
        </p>
        <p>
          İletişim formunda yazdığın mesaj ve isteğe bağlı e-posta, oyunun veritabanındaki feedback
          tablosuna yazılır. Bir e-posta kutusuna gönderilmez. Bu kayıtlar {FEEDBACK_RETENTION_DAYS}{' '}
          gün sonra silinir. Doğrudan yazmak için{' '}
          <a className="underline" href={`mailto:${DEVELOPER_EMAIL}`}>
            {DEVELOPER_EMAIL}
          </a>{' '}
          ve{' '}
          <a className="underline" href={DEVELOPER_SITE}>
            geliştirici sitesi
          </a>{' '}
          kullanılır.
        </p>
        <p>Reklam çerezi, ödeme bilgisi ve konum toplanmaz.</p>
      </main>
    </SiteLayout>
  );
}
