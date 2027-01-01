import type { DeckLanguage } from '@son-yorum/shared';
import { useId } from 'react';
import { t } from '../i18n';
import { LANGUAGE_NAMES } from '../i18n/LanguagePicker';

const OPTIONS: readonly DeckLanguage[] = ['tr', 'en'];

/** Language of the tweets and comments for everyone in the room. */
export function DeckLanguageField({
  value,
  onChange,
}: {
  value: DeckLanguage;
  onChange: (next: DeckLanguage) => void;
}) {
  const id = useId();
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor={id}>
      {t('Kartların dili')}
      <select
        id={id}
        className="field"
        value={value}
        onChange={(event) => {
          onChange(event.target.value === 'en' ? 'en' : 'tr');
        }}
      >
        {OPTIONS.map((language) => (
          <option key={language} value={language} lang={language}>
            {LANGUAGE_NAMES[language]}
          </option>
        ))}
      </select>
    </label>
  );
}
