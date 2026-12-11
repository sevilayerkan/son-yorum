import { DEVELOPER_SITE } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function AboutPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-muted">
        <PageTitle
          title="Hakkında"
          lede="Son Yorum!, Türk internet kültüründen ilham alan, arkadaşlarınla oynayabileceğin eğlenceli bir kart oyunudur."
        />
        <p>
          Ortaya çıkan gönderiye en iyi yorumu yapmaya çalışırken özel kartlarla rakiplerinin
          planlarını bozabilir, beklenmedik hamlelerle oyunun gidişatını değiştirebilirsin.
        </p>
        <p>Amacın basit: Elindeki kartları rakiplerinden önce bitirmek.</p>
        <p>
          Arkadaşlarınla özel bir oda oluşturabilir veya tek oyunculu modda botlara karşı
          oynayabilirsin. Oynamak için hesap oluşturman gerekmez.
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
