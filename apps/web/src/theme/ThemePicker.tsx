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
import { t } from '../i18n';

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

/** Themes as colour tiles. The name is in the label and tooltip; the pick also shows a check mark. */
export function ThemePicker() {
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

  const current = THEMES.find((item) => item.id === theme);

  return (
    <div className="flex flex-col gap-1">
      <p id={labelId} className="flex items-baseline justify-between px-1 text-sm font-semibold">
        <span>{t('Görünüm')}</span>
        <span className="text-xs font-normal text-muted">{current ? t(current.label) : null}</span>
      </p>
      <div role="group" aria-labelledby={labelId} className="grid grid-cols-4 gap-2">
        {THEMES.map((item) => {
          const selected = item.id === theme;
          return (
            <button
              key={item.id}
              type="button"
              className={`theme-tile relative grid min-h-11 place-items-center rounded-lg border-2 p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected ? 'border-accent' : 'border-transparent hover:border-border'}`}
              aria-label={t(item.label)}
              title={t(item.label)}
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
              {selected ? (
                <span
                  className="absolute -top-1.5 -right-1.5 grid h-4 w-4 place-items-center rounded-full bg-accent text-[10px] leading-none font-bold text-table"
                  aria-hidden="true"
                >
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
