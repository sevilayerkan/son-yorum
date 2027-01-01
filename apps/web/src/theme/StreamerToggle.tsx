import { useId } from 'react';
import { useStreamerMode } from './useStreamerMode';
import { t } from '../i18n';

export function StreamerToggle() {
  const { on, set } = useStreamerMode();
  const hintId = useId();
  return (
    <div className="flex flex-col gap-0.5">
      <label className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold">
        <input
          type="checkbox"
          checked={on}
          aria-describedby={hintId}
          onChange={(event) => {
            set(event.target.checked);
          }}
        />
        {t('Yayıncı modu')}
      </label>
      <p id={hintId} className="px-1 text-xs text-muted">
        {t('Oda kodu ekranda gizlenir. Davet linkini kopyalamak çalışır.')}
      </p>
    </div>
  );
}
