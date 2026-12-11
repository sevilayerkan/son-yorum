const COUNT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
const PERCENT = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 1 });

export function formatCount(value: number): string {
  return COUNT.format(value);
}

export function formatDecimal(value: number | null): string {
  if (value === null) return '—';
  return DECIMAL.format(value);
}

export function formatPercent(value: number | null): string {
  if (value === null) return '—';
  return PERCENT.format(value);
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${String(hours)} sa ${String(minutes)} dk`;
  if (minutes > 0) return `${String(minutes)} dk ${String(seconds)} sn`;
  return `${String(seconds)} sn`;
}

export function formatLatency(ms: number | null): string {
  if (ms === null) return '—';
  return `${COUNT.format(ms)} ms`;
}

export function formatUtcStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${day} UTC`;
}
