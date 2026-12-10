import { useState } from 'react';

export function ActivityLog({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  const latest = lines.length > 0 ? lines[lines.length - 1] : null;
  return (
    <aside className="order-3 min-w-0 border-t border-border bg-surface p-3 text-sm lg:order-none lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-ink">Olaylar</h2>
        <button
          className="btn-quiet min-h-11 px-3 lg:hidden"
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen((current) => !current);
          }}
        >
          {open ? 'Gizle' : 'Geçmiş'}
        </button>
      </div>
      <p className="mt-2 text-muted lg:hidden">{latest ?? 'Henüz olay yok.'}</p>
      <ul
        className={`${open ? 'mt-2 flex max-h-48' : 'hidden'} flex-col gap-1 overflow-y-auto text-muted lg:mt-2 lg:flex lg:max-h-none`}
      >
        {lines.length === 0 ? <li>Henüz olay yok.</li> : null}
        {lines.map((line, index) => (
          <li key={`${String(index)}-${line}`}>{line}</li>
        ))}
      </ul>
    </aside>
  );
}
