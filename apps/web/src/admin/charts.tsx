export function BarList({
  items,
  caption,
}: {
  items: readonly { label: string; value: number }[];
  caption: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  if (items.every((item) => item.value === 0)) {
    return <p className="text-sm text-muted">Bu aralıkta kayıt yok.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="sr-only">{caption}</p>
      {items.map((item) => (
        <div key={item.label} className="grid grid-cols-[7rem_1fr_auto] items-center gap-2 text-sm">
          <span>{item.label}</span>
          <svg
            viewBox="0 0 100 8"
            className="h-2 w-full"
            role="img"
            aria-label={`${item.label}: ${String(item.value)}`}
          >
            <rect x="0" y="0" width="100" height="8" fill="var(--sy-line)" />
            <rect x="0" y="0" width={(item.value / max) * 100} height="8" fill="var(--sy-accent)" />
          </svg>
          <span className="tabular-nums">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
