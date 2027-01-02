import { DEVELOPER_SITE, GAME_STORY_URL } from '@son-yorum/shared';
import { PageTitle, SiteLayout } from '../site/SiteLayout';
import { getLanguage, t } from '../i18n';

export function AboutPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-4 text-muted">
        <PageTitle
          title={t('Hakkında')}
          lede={t(
            'Son Yorum!, Türk internet kültüründen ilham alan, arkadaşlarınla oynayabileceğin eğlenceli bir kart oyunudur.',
          )}
        />
        <p>
          {t(
            'Ortaya çıkan gönderiye en iyi yorumu yapmaya çalışırken özel kartlarla rakiplerinin planlarını bozabilir, beklenmedik hamlelerle oyunun gidişatını değiştirebilirsin.',
          )}
        </p>
        <p>{t('Amacın basit: Elindeki kartları rakiplerinden önce bitirmek.')}</p>
        <p>
          {t(
            'Arkadaşlarınla özel bir oda oluşturabilir veya tek oyunculu modda botlara karşı oynayabilirsin. Oynamak için hesap oluşturman gerekmez.',
          )}
        </p>
        <p>
          <a
            className="underline"
            href={GAME_STORY_URL[getLanguage()]}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('Bu oyunun hikâyesi')}
          </a>
        </p>
        <p>
          <a className="underline" href={DEVELOPER_SITE} target="_blank" rel="noopener noreferrer">
            {t('Geliştirici sitesi')}
          </a>
        </p>
      </main>
    </SiteLayout>
  );
}
