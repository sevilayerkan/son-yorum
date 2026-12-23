import type { TimerSettings } from '@son-yorum/engine';

const PRESETS: { label: string; value: number | null }[] = [
  { label: 'Sınırsız', value: null },
  { label: '30 sn', value: 30_000 },
  { label: '60 sn', value: 60_000 },
  { label: '2 dk', value: 120_000 },
];

const TIMER_FIELDS: { key: keyof TimerSettings; label: string }[] = [
  { key: 'normalTurnMs', label: 'Normal sıra' },
  { key: 'reactionMs', label: 'Saldırı yanıtı' },
  { key: 'evaluationMs', label: 'Değerlendirme' },
];

const VOTE_FIELD: { key: keyof TimerSettings; label: string } = { key: 'voteMs', label: 'Oylama' };

export function timerLabel(value: number | null): string {
  const match = PRESETS.find((preset) => preset.value === value);
  if (match) return match.label;
  if (value === null) return 'Sınırsız';
  return `${String(Math.round(value / 1000))} sn`;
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
          {field.label}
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
                {preset.label}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
