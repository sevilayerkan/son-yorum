import { useState } from 'react';
import { t } from '../../i18n';

export function ActivityLog({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  const latest = lines.length > 0 ? lines[lines.length - 1] : t('Henüz olay yok.');
  return (
    <section className="rounded-xl border border-border bg-surface p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-ink">{t('Oyun geçmişi')}</h2>
        <button
          className="btn-quiet min-h-11 px-3"
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen((current) => !current);
          }}
        >
          {open ? t('Gizle') : t('Geçmiş')}
        </button>
      </div>
      <p className="mt-2 text-muted">{latest}</p>
      <ul
        className={open ? 'mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto text-muted' : 'hidden'}
      >
        {lines.length === 0 ? <li>{t('Henüz olay yok.')}</li> : null}
        {lines.map((line, index) => (
          <li key={`${String(index)}-${line}`}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
