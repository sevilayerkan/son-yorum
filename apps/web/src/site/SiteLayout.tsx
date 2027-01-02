import { BLOG_URL, SOURCE_URL } from '@son-yorum/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { LanguageSwitch } from '../i18n/LanguagePicker';
import { SettingsButton } from '../theme/SettingsButton';
import { BrandMark } from './BrandMark';
import { getLanguage, t } from '../i18n';

const NAV = [
  { to: '/rules', label: 'Nasıl oynanır?' },
  { to: '/cards', label: 'Kartlar' },
  { to: '/faq', label: 'SSS' },
  { to: '/contact', label: 'İletişim' },
] as const;

const FOOTER = [
  { to: '/rules', label: 'Kurallar' },
  { to: '/cards', label: 'Kartlar' },
  { to: '/faq', label: 'SSS' },
  { to: '/about', label: 'Hakkında' },
  { to: '/contact', label: 'İletişim' },
  { to: '/privacy', label: 'Gizlilik' },
  { to: '/terms', label: 'Kullanım koşulları' },
  { to: '/changelog', label: 'Sürüm notları' },
] as const;

export function SiteLayout({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)');
    const apply = (): void => {
      setCompact(media.matches);
      if (!media.matches) setMenuOpen(false);
    };
    apply();
    media.addEventListener('change', apply);
    return () => {
      media.removeEventListener('change', apply);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const onPointer = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [menuOpen]);

  const links = NAV.map((item) => (
    <NavLink
      key={item.to}
      to={item.to}
      className={({ isActive }) =>
        `text-sm ${isActive ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`
      }
      onClick={() => {
        setMenuOpen(false);
      }}
    >
      {t(item.label)}
    </NavLink>
  ));

  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <a
        href="#icerik"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-table"
      >
        {t('İçeriğe geç')}
      </a>
      <header className="site-header min-w-0 border-b border-border">
        <div className="mx-auto flex w-full max-w-[70rem] items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-lg font-black tracking-tight sm:text-xl"
          >
            <BrandMark size={32} />
            <span>
              SON YORUM<span className="text-accent">!</span>
            </span>
          </Link>
          <nav className="flex min-w-0 items-center gap-2 sm:gap-5" aria-label="Site">
            {compact ? (
              <div className="relative" ref={menuRef}>
                <button
                  className="btn-quiet min-h-11 px-2.5 text-sm"
                  type="button"
                  aria-expanded={menuOpen}
                  onClick={() => {
                    setMenuOpen((current) => !current);
                  }}
                >
                  {t('Menü')}
                </button>
                {menuOpen ? (
                  <div className="absolute right-0 z-30 mt-2 flex w-44 flex-col gap-2 rounded-xl border border-border bg-dialog p-3 shadow-lg">
                    {links}
                  </div>
                ) : null}
              </div>
            ) : (
              links
            )}
            <LanguageSwitch />
            <SettingsButton />
          </nav>
        </div>
      </header>
      <div
        id="icerik"
        className="site-main mx-auto w-full min-w-0 max-w-[70rem] flex-1 px-3 py-6 sm:px-6"
      >
        {children}
      </div>
      <footer className="site-footer border-t border-border">
        <nav
          className="mx-auto flex w-full max-w-[70rem] flex-wrap justify-center gap-x-4 gap-y-2 px-4 py-5 text-xs text-muted"
          aria-label={t('Alt')}
        >
          {FOOTER.map((item) => (
            <Link key={item.to} to={item.to} className="hover:text-ink">
              {t(item.label)}
            </Link>
          ))}
          <a
            href={BLOG_URL[getLanguage()]}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-ink"
          >
            Blog
            <span className="sr-only"> {t('(yeni sekmede açılır)')}</span>
          </a>
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
            GitHub
            <span className="sr-only"> {t('(yeni sekmede açılır)')}</span>
          </a>
        </nav>
      </footer>
    </div>
  );
}

export function PageTitle({ title, lede }: { title: string; lede?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {lede ? <p className="mt-2 max-w-2xl text-muted">{lede}</p> : null}
    </header>
  );
}
