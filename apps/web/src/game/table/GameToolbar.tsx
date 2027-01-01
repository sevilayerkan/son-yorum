import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { AnalyticsConsentControl } from '../../analytics/AnalyticsConsent';
import { ThemePicker } from '../../theme/ThemePicker';
import { SeasonalToggles } from '../../theme/SeasonalToggles';
import { GearIcon } from '../../theme/GearIcon';
import { StreamerToggle } from '../../theme/StreamerToggle';
import { RoomCode } from '../../site/RoomCode';
import type { TooltipBox } from './cardTooltip';
import {
  placeSettingsPopover,
  TOOLBAR_LABELS,
  volumePercentLabel,
  volumeSliderDisabled,
} from './toolbarLayout';
import { t } from '../../i18n';
import { LanguagePicker } from '../../i18n/LanguagePicker';

export interface GameToolbarProps {
  roomCode: string;
  round: number;
  phaseLabel: string;
  direction: 1 | -1;
  directionTick: number;
  secondsLeft: number | null;
  paused: boolean;
  /** The host stopped the game (as opposed to too few players being connected). */
  hostPaused: boolean;
  /** Only the host, and only while a game runs. */
  canPause: boolean;
  pauseBusy: boolean;
  onPauseChange: (paused: boolean) => void;
  connected: boolean;
  motionOn: boolean;
  soundOn: boolean;
  volume: number;
  onMotionChange: (next: boolean) => void;
  onSoundChange: (next: boolean) => void;
  onVolumeChange: (next: number) => void;
  onRules: () => void;
  onLeave: () => void;
}

function boxOf(rect: DOMRect): TooltipBox {
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
    </svg>
  );
}

function ResumeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="currentColor" d="M8 5.5v13l10.5-6.5L8 5.5Z" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        d="M5 5.5h5.5A2.5 2.5 0 0 1 13 8v11a2 2 0 0 0-2-2H5v-11.5ZM19 5.5h-5.5A2.5 2.5 0 0 0 11 8v11a2 2 0 0 1 2-2h6V5.5Z"
      />
    </svg>
  );
}

function LeaveIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 7V5H5v14h5v-2M10 12h9M16 8l4 4-4 4"
      />
    </svg>
  );
}

function ToolbarButton({
  label,
  onClick,
  buttonRef,
  expanded,
  controls,
  pressed,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  expanded?: boolean;
  controls?: string;
  pressed?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      className="toolbar-control toolbar-control-icon btn-quiet"
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function GameToolbar({
  roomCode,
  round,
  phaseLabel,
  direction,
  directionTick,
  secondsLeft,
  paused,
  hostPaused,
  canPause,
  pauseBusy,
  onPauseChange,
  connected,
  motionOn,
  soundOn,
  volume,
  onMotionChange,
  onSoundChange,
  onVolumeChange,
  onRules,
  onLeave,
}: GameToolbarProps) {
  const barRef = useRef<HTMLElement>(null);
  const settingsRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const [open, setOpen] = useState(false);
  const sliderDisabled = volumeSliderDisabled(soundOn);

  useLayoutEffect(() => {
    if (!open) return;
    const popover = popoverRef.current;
    const anchor = settingsRef.current;
    if (popover === null || anchor === null) return;
    const place = (): void => {
      const dock = document.querySelector('[data-hand-dock]');
      const reserved = dock instanceof HTMLElement ? boxOf(dock.getBoundingClientRect()) : null;
      const placed = placeSettingsPopover(
        boxOf(anchor.getBoundingClientRect()),
        boxOf(popover.getBoundingClientRect()),
        { width: window.innerWidth, height: window.innerHeight },
        reserved,
      );
      popover.style.top = `${placed.top}px`;
      popover.style.left = `${placed.left}px`;
      popover.style.visibility = 'visible';
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(anchor);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      if (restoreFocus.current) {
        restoreFocus.current = false;
        settingsRef.current?.focus({ preventScroll: true });
      }
      return;
    }
    const first = popoverRef.current?.querySelector<HTMLElement>('button, input:not(:disabled)');
    first?.focus({ preventScroll: true });
    const onPointer = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target)) return;
      if (settingsRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        restoreFocus.current = true;
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || popoverRef.current === null) return;
      const items = [
        ...popoverRef.current.querySelectorAll<HTMLElement>('button, input:not(:disabled)'),
      ];
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (firstItem === undefined || lastItem === undefined) return;
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function toggleSettings(): void {
    if (open) restoreFocus.current = true;
    setOpen(!open);
  }

  const summary = (
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-accent">
        <RoomCode code={roomCode} />
        <span>
          {t('Tur')} {round}
        </span>
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-table">
          {phaseLabel}
        </span>
        <span
          key={`${direction}-${directionTick}`}
          className={directionTick > 0 ? 'direction-tick' : undefined}
        >
          {t('yön')} {direction === 1 ? t('düz →') : t('← ters')}
        </span>
      </p>
      <p className="text-sm text-muted">
        {secondsLeft === null ? t('Süre yok') : t('{0} sn', secondsLeft)}
        {hostPaused ? ` · ${t('oyun durduruldu')}` : paused ? ` · ${t('oda duraklatıldı')}` : ''}
        {connected ? '' : ` · ${t('bağlantı yok')}`}
      </p>
    </div>
  );

  const popover =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            id="game-settings"
            role="dialog"
            aria-label={t(TOOLBAR_LABELS.settings)}
            className="settings-popover"
            style={{ visibility: 'hidden' }}
          >
            <div className="flex flex-col gap-2">
              <button
                className="btn-quiet min-h-11 w-full justify-between"
                type="button"
                aria-pressed={motionOn}
                onClick={() => {
                  onMotionChange(!motionOn);
                }}
              >
                <span>{t(TOOLBAR_LABELS.motion)}</span>
                <span>{motionOn ? t('Açık') : t('Kapalı')}</span>
              </button>
              <button
                className="btn-quiet min-h-11 w-full justify-between"
                type="button"
                aria-pressed={soundOn}
                onClick={() => {
                  onSoundChange(!soundOn);
                }}
              >
                <span>{t(TOOLBAR_LABELS.sound)}</span>
                <span>{soundOn ? t('Açık') : t('Kapalı')}</span>
              </button>
              <label className="flex flex-col gap-1 px-1 text-sm">
                <span className="flex items-center justify-between">
                  <span>{t(TOOLBAR_LABELS.volume)}</span>
                  <span className="tabular-nums">{volumePercentLabel(volume)}</span>
                </span>
                <input
                  className="h-11 w-full disabled:opacity-40"
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={volume}
                  disabled={sliderDisabled}
                  aria-label={t(TOOLBAR_LABELS.volume)}
                  aria-valuetext={volumePercentLabel(volume)}
                  onChange={(event) => {
                    onVolumeChange(Number(event.target.value));
                  }}
                />
              </label>
              <div className="mt-1 border-t border-border pt-2">
                <LanguagePicker />
                <StreamerToggle />
                <SeasonalToggles />
                <ThemePicker />
                <AnalyticsConsentControl />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <header
      ref={barRef}
      className="relative flex min-w-0 flex-nowrap items-center justify-between gap-2"
    >
      {summary}
      <div className="flex shrink-0 flex-nowrap items-center gap-2">
        {canPause ? (
          <ToolbarButton
            label={hostPaused ? t(TOOLBAR_LABELS.resume) : t(TOOLBAR_LABELS.pause)}
            disabled={pauseBusy}
            onClick={() => {
              onPauseChange(!hostPaused);
            }}
          >
            {hostPaused ? <ResumeIcon /> : <PauseIcon />}
          </ToolbarButton>
        ) : null}
        <ToolbarButton
          label={t(TOOLBAR_LABELS.settings)}
          buttonRef={settingsRef}
          expanded={open}
          controls="game-settings"
          onClick={toggleSettings}
        >
          <GearIcon />
        </ToolbarButton>
        <ToolbarButton label={t(TOOLBAR_LABELS.rules)} onClick={onRules}>
          <BookIcon />
        </ToolbarButton>
        <ToolbarButton label={t(TOOLBAR_LABELS.leave)} onClick={onLeave}>
          <LeaveIcon />
        </ToolbarButton>
      </div>
      {popover}
    </header>
  );
}
