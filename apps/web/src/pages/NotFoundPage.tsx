import { Link } from 'react-router';
import { SiteLayout } from '../site/SiteLayout';

export function NotFoundPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-6">
        <h1 className="text-3xl font-bold">Sayfa yok</h1>
        <p className="text-lg text-neutral-300">
          Aradığın gönderi sahibi tarafından silinmiş olabilir.
        </p>
        <Link to="/" className="btn-primary w-fit">
          Ana sayfa
        </Link>
      </main>
    </SiteLayout>
  );
}
