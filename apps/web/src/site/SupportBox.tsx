import { useId } from 'react';
import { t } from '../i18n';

export const SUPPORT_URL = 'https://buymeacoffee.com/notdepressedeveloper';

/** Optional support request. The page loads nothing from the support site until clicked. */
export function SupportBox() {
  const titleId = useId();
  return (
    <aside
      aria-labelledby={titleId}
      className="flex w-full flex-col items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-center"
    >
      <h2 id={titleId} className="font-semibold">
        {t('Oyunu beğendin mi?')}
      </h2>
      <p className="text-sm text-muted">
        {t("Devamının gelmesi için Son Yorum!'u desteklemek ister misin?")}
      </p>
      <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">
        <span aria-hidden="true">☕</span> {t('Bir kahve ısmarla')}
        <span className="sr-only"> {t('(yeni sekmede açılır)')}</span>
      </a>
    </aside>
  );
}
