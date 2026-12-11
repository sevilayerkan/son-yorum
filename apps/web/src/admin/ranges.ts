export type DatePreset = 'today' | '7d' | '30d' | 'custom' | 'all';

export interface UtcWindow {
  from: string | null;
  to: string | null;
}

function midnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function shift(day: Date, days: number): Date {
  return new Date(day.getTime() + days * 24 * 60 * 60 * 1000);
}

function iso(day: Date): string {
  return day.toISOString().slice(0, 10);
}

/** Half-open UTC dates. The end day of a custom range is inclusive in the form and exclusive here. */
export function utcWindow(
  preset: DatePreset,
  now: Date,
  custom: { from: string; to: string },
): UtcWindow | null {
  if (preset === 'all') return { from: null, to: null };
  const start = midnight(now);
  if (preset === 'today') return { from: iso(start), to: iso(shift(start, 1)) };
  if (preset === '7d') return { from: iso(shift(start, -6)), to: iso(shift(start, 1)) };
  if (preset === '30d') return { from: iso(shift(start, -29)), to: iso(shift(start, 1)) };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(custom.from) || !/^\d{4}-\d{2}-\d{2}$/.test(custom.to)) {
    return null;
  }
  if (custom.from > custom.to) return null;
  const end = new Date(`${custom.to}T00:00:00.000Z`);
  if (Number.isNaN(end.getTime())) return null;
  return { from: custom.from, to: iso(shift(end, 1)) };
}

export function queryString(window: UtcWindow, mode: string): string {
  const params = new URLSearchParams({ mode });
  if (window.from !== null && window.to !== null) {
    params.set('from', window.from);
    params.set('to', window.to);
  }
  return params.toString();
}
