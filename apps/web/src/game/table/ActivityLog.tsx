export function ActivityLog({ lines }: { lines: string[] }) {
  return (
    <aside className="order-3 max-h-48 min-w-0 overflow-y-auto border-t border-white/10 bg-surface p-3 text-sm lg:order-none lg:max-h-none lg:min-h-0 lg:border-t-0 lg:border-l">
      <h2 className="mb-2 font-semibold text-ink">Olaylar</h2>
      <ul className="flex flex-col gap-1 text-muted">
        {lines.length === 0 ? <li>Henüz olay yok.</li> : null}
        {lines.map((line, index) => (
          <li key={`${String(index)}-${line}`}>{line}</li>
        ))}
      </ul>
    </aside>
  );
}
