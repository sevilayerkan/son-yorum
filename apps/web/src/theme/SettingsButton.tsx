import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  clampVolume,
  PREFS_CHANGE_EVENT,
  readPrefs,
  writePrefs,
  type PrefStorage,
  type TablePrefs,
} from '../game/table/prefs';
import { releaseSound, unlockSound } from '../game/table/sound';
import {
  placeSettingsPopover,
  TOOLBAR_LABELS,
  volumePercentLabel,
  volumeSliderDisabled,
} from '../game/table/toolbarLayout';
import { AnalyticsConsentControl } from '../analytics/AnalyticsConsent';
import type { TooltipBox } from '../game/table/cardTooltip';
import { GearIcon } from './GearIcon';
import { SeasonalToggles } from './SeasonalToggles';
import { StreamerToggle } from './StreamerToggle';
import { ThemePicker } from './ThemePicker';
import { t } from '../i18n';
import { LanguagePicker } from '../i18n/LanguagePicker';

function boxOf(rect: DOMRect): TooltipBox {
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

function store(read: () => Storage): PrefStorage | null {
  try {
    return read();
  } catch {
    return null;
  }
}

function loadPrefs(): TablePrefs {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return readPrefs(
    store(() => localStorage),
    store(() => sessionStorage),
    reduced,
  );
}

export function SettingsButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<TablePrefs>(loadPrefs);
  const sliderDisabled = volumeSliderDisabled(prefs.soundOn);

  useEffect(() => {
    const sync = (): void => {
      setPrefs(loadPrefs());
    };
    window.addEventListener(PREFS_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PREFS_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function commit(next: TablePrefs): void {
    writePrefs([store(() => localStorage), store(() => sessionStorage)], next);
    setPrefs(next);
    window.dispatchEvent(new Event(PREFS_CHANGE_EVENT));
  }

  useEffect(() => {
    if (!open) return;
    const popover = popoverRef.current;
    const anchor = buttonRef.current;
    if (popover === null || anchor === null) return;
    const place = (): void => {
      const placed = placeSettingsPopover(
        boxOf(anchor.getBoundingClientRect()),
        boxOf(popover.getBoundingClientRect()),
        { width: window.innerWidth, height: window.innerHeight },
      );
      popover.style.top = `${placed.top}px`;
      popover.style.left = `${placed.left}px`;
      popover.style.visibility = 'visible';
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      if (restoreFocus.current) {
        restoreFocus.current = false;
        buttonRef.current?.focus({ preventScroll: true });
      }
      return;
    }
    const onPointer = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        restoreFocus.current = true;
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const popover =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            id={panelId}
            role="dialog"
            aria-label={t('Görünüm ve ses')}
            className="settings-popover"
            style={{ visibility: 'hidden' }}
          >
            <div className="flex flex-col gap-2">
              <LanguagePicker />
              <ThemePicker />
              <SeasonalToggles />
              <StreamerToggle />
              <button
                className="btn-quiet min-h-11 w-full justify-between"
                type="button"
                aria-pressed={prefs.motionOn}
                onClick={() => {
                  commit({ ...prefs, motionOn: !prefs.motionOn });
                }}
              >
                <span>{t(TOOLBAR_LABELS.motion)}</span>
                <span>{prefs.motionOn ? t('Açık') : t('Kapalı')}</span>
              </button>
              <button
                className="btn-quiet min-h-11 w-full justify-between"
                type="button"
                aria-pressed={prefs.soundOn}
                onClick={() => {
                  const soundOn = !prefs.soundOn;
                  commit({ ...prefs, soundOn });
                  if (soundOn) unlockSound();
                  else releaseSound();
                }}
              >
                <span>{t(TOOLBAR_LABELS.sound)}</span>
                <span>{prefs.soundOn ? t('Açık') : t('Kapalı')}</span>
              </button>
              <label className="flex flex-col gap-1 px-1 text-sm">
                <span className="flex items-center justify-between">
                  <span>{t(TOOLBAR_LABELS.volume)}</span>
                  <span className="tabular-nums">{volumePercentLabel(prefs.volume)}</span>
                </span>
                <input
                  className="h-11 w-full disabled:opacity-40"
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={prefs.volume}
                  disabled={sliderDisabled}
                  aria-label={t(TOOLBAR_LABELS.volume)}
                  aria-valuetext={volumePercentLabel(prefs.volume)}
                  onChange={(event) => {
                    commit({ ...prefs, volume: clampVolume(Number(event.target.value)) });
                  }}
                />
              </label>
              <AnalyticsConsentControl />
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={buttonRef}
        className="toolbar-control toolbar-control-icon btn-quiet shrink-0"
        type="button"
        aria-label={t(TOOLBAR_LABELS.settings)}
        title={t(TOOLBAR_LABELS.settings)}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (open) restoreFocus.current = true;
          setOpen((current) => !current);
        }}
      >
        <GearIcon />
      </button>
      {popover}
    </>
  );
}
