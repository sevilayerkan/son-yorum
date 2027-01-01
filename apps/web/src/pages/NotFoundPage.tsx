import { Link } from 'react-router';
import { SiteLayout } from '../site/SiteLayout';
import { t } from '../i18n';

export function NotFoundPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-6">
        <h1 className="text-3xl font-bold">{t('Sayfa yok')}</h1>
        <p className="text-lg text-muted">
          {t('Aradığın gönderi sahibi tarafından silinmiş olabilir.')}
        </p>
        <Link to="/" className="btn-primary w-fit">
          {t('Ana sayfa')}
        </Link>
      </main>
    </SiteLayout>
  );
}
