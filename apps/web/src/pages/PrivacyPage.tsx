import { DEVELOPER_EMAIL, DEVELOPER_SITE, FEEDBACK_RETENTION_DAYS } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function PrivacyPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-muted">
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
        <p>
          Kullanım ölçümü isteğe bağlıdır ve onayın olmadan istek atılmaz. Onay verirsen tarayıcı,
          sabit sayfa adları ve görünüm tercihlerini (tema, kar, ışık, süs, ses, ses düzeyi aralığı,
          animasyon ve sistemdeki azaltılmış hareket) Google Analytics 4 ile paylaşabilir.
          Cloudflare Web Analytics ayrı bir çerçevede yalnız genel bir sayfa ölçümü için hazırlanır;
          oda kodu bu isteklere konmaz. Reddetmek ve sonradan Ayarlar’dan vazgeçmek aynı düğmelerle
          yapılır. Vazgeçince yeni ölçüm durur. Google çerezleri silinmeye çalışılır. Yolda olan bir
          istek geri alınamaz; üçüncü taraf betiği kaldıktan sonra sayfayı yenilemek ölçümün
          durduğunu kesinleştirir.
        </p>
        <p>
          Bu ölçümler oyunun kendi veritabanındaki oda ve el istatistiklerinin yerine geçmez. Oda
          kodu, takma ad, yeniden bağlanma anahtarı, el, yorum taslağı, iletişim metni ve e-posta
          ölçüme konmaz. Onay anahtarı bir izleme kimliği değildir ve tarayıcıda kalır. Ölçüm
          kimliği olmayan derlemede istek yoktur. Bu kontroller tek başına hukuki uygunluk iddiası
          değildir.
        </p>
        <p>Reklam çerezi, ödeme bilgisi ve konum toplanmaz.</p>
      </main>
    </SiteLayout>
  );
}
