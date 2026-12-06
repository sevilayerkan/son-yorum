import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';

const NAV = [
  { to: '/rules', label: 'Kurallar' },
  { to: '/cards', label: 'Kartlar' },
  { to: '/faq', label: 'SSS' },
] as const;

const FOOTER = [
  ...NAV,
  { to: '/about', label: 'Hakkında' },
  { to: '/contact', label: 'İletişim' },
  { to: '/privacy', label: 'Gizlilik' },
  { to: '/terms', label: 'Koşullar' },
  { to: '/changelog', label: 'Sürüm notları' },
] as const;

export function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#icerik"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:rounded-lg focus:bg-purple-600 focus:px-3 focus:py-2"
      >
        İçeriğe geç
      </a>
      <header className="border-b border-neutral-800">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Link to="/" className="font-semibold tracking-widest text-purple-300">
            SON YORUM!
          </Link>
          <nav className="flex flex-wrap gap-4 text-sm" aria-label="Site">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  isActive ? 'text-white' : 'text-neutral-400 hover:text-white'
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <div id="icerik" className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
        {children}
      </div>
      <footer className="border-t border-neutral-800">
        <nav
          className="mx-auto flex max-w-3xl flex-wrap gap-x-4 gap-y-2 px-6 py-6 text-sm text-neutral-400"
          aria-label="Alt"
        >
          {FOOTER.map((item) => (
            <Link key={item.to} to={item.to} className="hover:text-white">
              {item.label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}

export function PageTitle({ title, lede }: { title: string; lede?: string }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl font-bold">{title}</h1>
      {lede ? <p className="mt-3 text-neutral-300">{lede}</p> : null}
    </header>
  );
}
