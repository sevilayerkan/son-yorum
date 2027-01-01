import { STARTING_COMMENTS_MAX, STARTING_COMMENTS_MIN } from '@son-yorum/engine';
import { useId } from 'react';
import { t } from '../i18n';

const OPTIONS = Array.from(
  { length: STARTING_COMMENTS_MAX - STARTING_COMMENTS_MIN + 1 },
  (_, index) => STARTING_COMMENTS_MIN + index,
);

/** Comments in each starting hand. The one special card is always dealt on top. */
export function StartingCommentsField({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  const id = useId();
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor={id}>
      {t('Başlangıç kartları')}
      <select
        id={id}
        className="field"
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      >
        {OPTIONS.map((count) => (
          <option key={count} value={count}>
            {count} {t('yorum + 1 özel kart')}
          </option>
        ))}
      </select>
    </label>
  );
}
