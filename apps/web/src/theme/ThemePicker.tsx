import { useEffect, useId, useState } from 'react';
import type { PrefStorage } from '../game/table/prefs';
import {
  applyTheme,
  readTheme,
  THEME_CHANGE_EVENT,
  THEMES,
  writeTheme,
  type ThemeId,
} from './themes';

function browserStorage(): PrefStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Keeps the saved theme on the document when the picker is closed. */
export function ThemeSync() {
  useEffect(() => {
    const sync = (): void => {
      applyTheme(document.documentElement, readTheme(browserStorage()));
    };
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return null;
}

export function ThemePicker({ variant = 'stack' }: { variant?: 'stack' | 'row' }) {
  const labelId = useId();
  const [theme, setTheme] = useState<ThemeId>(() => readTheme(browserStorage()));

  useEffect(() => {
    applyTheme(document.documentElement, theme);
  }, [theme]);

  useEffect(() => {
    const sync = (): void => {
      setTheme(readTheme(browserStorage()));
    };
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function choose(next: ThemeId): void {
    writeTheme(browserStorage(), next);
    setTheme(next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return (
    <div className="flex flex-col gap-1">
      <p id={labelId} className="px-1 text-sm font-semibold">
        Görünüm
      </p>
      <div
        role="group"
        aria-labelledby={labelId}
        className={variant === 'row' ? 'flex flex-wrap gap-2' : 'flex flex-col gap-1'}
      >
        {THEMES.map((item) => {
          const selected = item.id === theme;
          return (
            <button
              key={item.id}
              type="button"
              className={`flex min-h-11 items-center gap-2 rounded-lg border px-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected ? 'border-accent bg-hover' : 'border-border bg-surface'} ${variant === 'row' ? '' : 'w-full'}`}
              aria-pressed={selected}
              onClick={() => {
                choose(item.id);
              }}
            >
              <span
                className="theme-swatch"
                style={{ background: item.background }}
                aria-hidden="true"
              >
                <span style={{ background: item.surface }} />
                <span style={{ background: item.accent }} />
              </span>
              <span className="min-w-0 flex-1">{item.label}</span>
              {variant === 'stack' ? (
                <span
                  className={`w-14 text-right text-xs font-semibold ${selected ? '' : 'invisible'}`}
                  aria-hidden={!selected}
                >
                  Seçili
                </span>
              ) : (
                <span className="sr-only">{selected ? 'Seçili' : ''}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
