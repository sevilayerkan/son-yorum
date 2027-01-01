import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SiteLayout } from './SiteLayout';
import { t } from '../i18n';

export function FormFrame({
  title,
  lede,
  children,
}: {
  title: string;
  lede?: string;
  children: ReactNode;
}) {
  return (
    <SiteLayout>
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <Link to="/" className="text-sm text-muted">
          {t('← Ana sayfa')}
        </Link>
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <header>
            <h1 className="text-2xl font-bold">{title}</h1>
            {lede ? <p className="mt-1 text-sm text-muted">{lede}</p> : null}
          </header>
          {children}
        </section>
      </div>
    </SiteLayout>
  );
}
