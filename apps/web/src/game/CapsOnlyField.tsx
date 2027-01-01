import { useId } from 'react';
import { t } from '../i18n';

/** Turns every comment card into a picture. Shown only when the chosen deck has enough of them. */
export function CapsOnlyField({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const hintId = useId();
  return (
    <div className="text-sm">
      <label className="flex min-h-11 items-center gap-2 font-semibold">
        <input
          type="checkbox"
          checked={value}
          aria-describedby={hintId}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        {t('Yalnız caps ile oyna')}
      </label>
      <p id={hintId} className="text-muted">
        {t('Bütün yorum kartları görsel olur. Aynı caps birden fazla gelebilir.')}
      </p>
    </div>
  );
}
