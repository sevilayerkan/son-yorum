import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { AnalyticsConsentControl } from '../../analytics/AnalyticsConsent';
import { ThemePicker } from '../../theme/ThemePicker';
import { SeasonalToggles } from '../../theme/SeasonalToggles';
import type { TooltipBox } from './cardTooltip';
import {
  placeSettingsPopover,
  TOOLBAR_LABELS,
  toolbarUsesIcons,
  volumePercentLabel,
  volumeSliderDisabled,
} from './toolbarLayout';

export interface GameToolbarProps {
  roomCode: string;
  round: number;
  phaseLabel: string;
  direction: 1 | -1;
  directionTick: number;
  secondsLeft: number | null;
  paused: boolean;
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

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        d="M10.1 2.7h3.8l.6 2.1c.6.2 1.1.5 1.6.9l2-.9 1.9 1.9-.9 2c.4.5.7 1 .9 1.6l2.1.6v3.8l-2.1.6c-.2.6-.5 1.1-.9 1.6l.9 2-1.9 1.9-2-.9c-.5.4-1 .7-1.6.9l-.6 2.1h-3.8l-.6-2.1c-.6-.2-1.1-.5-1.6-.9l-2 .9-1.9-1.9.9-2a6 6 0 0 1-.9-1.6l-2.1-.6V9.9l2.1-.6c.2-.6.5-1.1.9-1.6l-.9-2 1.9-1.9 2 .9c.5-.4 1-.7 1.6-.9l.6-2.1Z"
      />
      <circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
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
  iconOnly,
  label,
  onClick,
  buttonRef,
  expanded,
  controls,
  children,
}: {
  iconOnly: boolean;
  label: string;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  expanded?: boolean;
  controls?: string;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      className={
        iconOnly ? 'toolbar-control toolbar-control-icon btn-quiet' : 'toolbar-control btn-quiet'
      }
      type="button"
      aria-label={label}
      title={iconOnly ? label : undefined}
      aria-expanded={expanded}
      aria-controls={controls}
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
  const probeRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const [icons, setIcons] = useState(false);
  const [open, setOpen] = useState(false);
  const sliderDisabled = volumeSliderDisabled(soundOn);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const probe = probeRef.current;
    if (bar === null || probe === null) return;
    const measure = (): void => {
      setIcons(toolbarUsesIcons(bar.clientWidth, probe.scrollWidth));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
    };
  }, []);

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
  }, [open, icons]);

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
        <span>{roomCode}</span>
        <span>Tur {round}</span>
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-table">
          {phaseLabel}
        </span>
        <span
          key={`${direction}-${directionTick}`}
          className={directionTick > 0 ? 'direction-tick' : undefined}
        >
          yön {direction === 1 ? 'düz →' : '← ters'}
        </span>
      </p>
      <p className="text-sm text-muted">
        {secondsLeft === null ? 'Süre yok' : `${String(secondsLeft)} sn`}
        {paused ? ' · oda duraklatıldı' : ''}
        {connected ? '' : ' · bağlantı yok'}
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
            aria-label={TOOLBAR_LABELS.settings}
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
                <span>{TOOLBAR_LABELS.motion}</span>
                <span>{motionOn ? 'Açık' : 'Kapalı'}</span>
              </button>
              <button
                className="btn-quiet min-h-11 w-full justify-between"
                type="button"
                aria-pressed={soundOn}
                onClick={() => {
                  onSoundChange(!soundOn);
                }}
              >
                <span>{TOOLBAR_LABELS.sound}</span>
                <span>{soundOn ? 'Açık' : 'Kapalı'}</span>
              </button>
              <label className="flex flex-col gap-1 px-1 text-sm">
                <span className="flex items-center justify-between">
                  <span>{TOOLBAR_LABELS.volume}</span>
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
                  aria-label={TOOLBAR_LABELS.volume}
                  aria-valuetext={volumePercentLabel(volume)}
                  onChange={(event) => {
                    onVolumeChange(Number(event.target.value));
                  }}
                />
              </label>
              <div className="mt-1 border-t border-border pt-2">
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
      data-toolbar-mode={icons ? 'icons' : 'text'}
      className="relative flex min-w-0 flex-nowrap items-center justify-between gap-2"
    >
      {summary}
      <div className="flex shrink-0 flex-nowrap items-center gap-2">
        <ToolbarButton
          iconOnly={icons}
          label={TOOLBAR_LABELS.settings}
          buttonRef={settingsRef}
          expanded={open}
          controls="game-settings"
          onClick={toggleSettings}
        >
          {icons ? <GearIcon /> : TOOLBAR_LABELS.settings}
        </ToolbarButton>
        <ToolbarButton iconOnly={icons} label={TOOLBAR_LABELS.rules} onClick={onRules}>
          {icons ? <BookIcon /> : TOOLBAR_LABELS.rules}
        </ToolbarButton>
        <ToolbarButton iconOnly={icons} label={TOOLBAR_LABELS.leave} onClick={onLeave}>
          {icons ? <LeaveIcon /> : TOOLBAR_LABELS.leave}
        </ToolbarButton>
      </div>
      <div
        ref={probeRef}
        className="pointer-events-none fixed top-0 -left-[9999px] flex w-max flex-nowrap items-center gap-2"
        aria-hidden="true"
      >
        <span className="toolbar-control btn-quiet">{TOOLBAR_LABELS.settings}</span>
        <span className="toolbar-control btn-quiet">{TOOLBAR_LABELS.rules}</span>
        <span className="toolbar-control btn-quiet">{TOOLBAR_LABELS.leave}</span>
      </div>
      {popover}
    </header>
  );
}
