import { GlobeIcon } from './GlobeIcon';
import { setLanguage, t, useLanguage, type Language } from './index';

/** Each language is named in itself, so it can be found from the other one. */
export const LANGUAGE_NAMES: Record<Language, string> = { tr: 'Türkçe', en: 'English' };

const LANGUAGES: readonly Language[] = ['tr', 'en'];

/** Interface language of this browser only. The room's deck language is a lobby setting. */
export function LanguagePicker() {
  const language = useLanguage();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 px-1 text-sm font-semibold">{t('Arayüz dili')}</legend>
      <div className="grid grid-cols-2 gap-2">
        {LANGUAGES.map((item) => (
          <button
            key={item}
            type="button"
            lang={item}
            className={`btn-quiet min-h-11 gap-1.5 text-sm ${item === language ? 'font-bold ring-2 ring-accent' : ''}`}
            aria-pressed={item === language}
            onClick={() => {
              setLanguage(item);
            }}
          >
            {item === language ? <span aria-hidden="true">✓</span> : null}
            {LANGUAGE_NAMES[item]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** One-tap switch for the site header. Its name and tooltip give the language it switches to. */
export function LanguageSwitch() {
  const next: Language = useLanguage() === 'tr' ? 'en' : 'tr';
  return (
    <button
      type="button"
      lang={next}
      className="toolbar-control toolbar-control-icon btn-quiet shrink-0"
      aria-label={LANGUAGE_NAMES[next]}
      title={LANGUAGE_NAMES[next]}
      onClick={() => {
        setLanguage(next);
      }}
    >
      <GlobeIcon />
    </button>
  );
}
