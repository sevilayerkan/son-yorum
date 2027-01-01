import { useSeasonal } from './useSeasonal';
import { t } from '../i18n';

const TOGGLES = [
  { key: 'snow', label: 'Kar yağışı' },
  { key: 'lights', label: 'Renkli yılbaşı ışıkları' },
  { key: 'decor', label: 'Yılbaşı süslemeleri' },
] as const;

export function SeasonalToggles() {
  const { prefs, update } = useSeasonal();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="px-1 text-sm font-semibold">{t('Yılbaşı')}</legend>
      {TOGGLES.map((item) => (
        <label key={item.key} className="flex min-h-11 items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={prefs[item.key]}
            onChange={(event) => {
              update({ [item.key]: event.target.checked });
            }}
          />
          {t(item.label)}
        </label>
      ))}
    </fieldset>
  );
}
