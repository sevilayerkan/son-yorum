import type { TimerSettings } from '@son-yorum/engine';
import { t } from '../i18n';

const PRESETS: { label: string; value: number | null }[] = [
  { label: 'Sınırsız', value: null },
  { label: '30 sn', value: 30_000 },
  { label: '60 sn', value: 60_000 },
  { label: '2 dk', value: 120_000 },
];

/** An unset normal timer still caps a turn at 2 minutes (engine MAX_TURN_MS). */
export const UNSET_TURN_LABEL = 'Ayarsız (en fazla 2 dk)';

function unsetLabel(key: keyof TimerSettings): string {
  return key === 'normalTurnMs' ? t(UNSET_TURN_LABEL) : t('Sınırsız');
}

const TIMER_FIELDS: { key: keyof TimerSettings; label: string }[] = [
  { key: 'normalTurnMs', label: 'Normal sıra' },
  { key: 'reactionMs', label: 'Saldırı yanıtı' },
  { key: 'evaluationMs', label: 'Değerlendirme' },
];

const VOTE_FIELD: { key: keyof TimerSettings; label: string } = { key: 'voteMs', label: 'Oylama' };

export function timerLabel(value: number | null, key?: keyof TimerSettings): string {
  if (value === null) return key === undefined ? t('Sınırsız') : unsetLabel(key);
  const match = PRESETS.find((preset) => preset.value === value);
  if (match) return t(match.label);
  return t('{0} sn', Math.round(value / 1000));
}

export function TimerFields({
  value,
  onChange,
  showVote = false,
}: {
  value: TimerSettings;
  onChange: (next: TimerSettings) => void;
  /** Adds the voting clock, used only when the lobby chose voting. */
  showVote?: boolean;
}) {
  const fields = showVote ? [...TIMER_FIELDS, VOTE_FIELD] : TIMER_FIELDS;
  return (
    <div className="grid gap-3">
      {fields.map((field) => (
        <label key={field.key} className="flex flex-col gap-1 text-sm">
          {t(field.label)}
          <select
            className="field"
            value={String(value[field.key] ?? null)}
            onChange={(event) => {
              const raw = event.target.value;
              onChange({ ...value, [field.key]: raw === 'null' ? null : Number(raw) });
            }}
          >
            {PRESETS.map((preset) => (
              <option key={preset.label} value={String(preset.value)}>
                {preset.value === null ? unsetLabel(field.key) : t(preset.label)}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
