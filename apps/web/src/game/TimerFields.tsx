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

export function timerLabel(value: number | null): string {
  const match = PRESETS.find((preset) => preset.value === value);
  if (match) return match.label;
  if (value === null) return 'Sınırsız';
  return `${String(Math.round(value / 1000))} sn`;
}

export function TimerFields({
  value,
  onChange,
}: {
  value: TimerSettings;
  onChange: (next: TimerSettings) => void;
}) {
  return (
    <div className="grid gap-3">
      {TIMER_FIELDS.map((field) => (
        <label key={field.key} className="flex flex-col gap-1 text-sm">
          {field.label}
          <select
            className="field"
            value={String(value[field.key])}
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
