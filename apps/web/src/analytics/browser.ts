import { PREFS_CHANGE_EVENT, readPrefs, type PrefStorage } from '../game/table/prefs';
import { readSeasonal, SEASONAL_CHANGE_EVENT } from '../theme/seasonal';
import { readTheme, THEME_CHANGE_EVENT } from '../theme/themes';
import { appearanceChanges, appearanceSnapshot, type AppearanceState } from './appearance';
import { currentAnalyticsConfig, type AnalyticsConfig } from './config';
import {
  expireCookieStrings,
  googleAnalyticsCookieNames,
  readConsent,
  writeConsent,
  type ConsentChoice,
} from './consent';
import type { AnalyticsEventName } from './events';
import {
  gtagInstalled,
  installGtag,
  regrantGtag,
  sendGtagEvent,
  setMeasurementPaused,
  setPageLabels,
  withdrawGtag,
  type GtagDocument,
  type GtagWindow,
} from './gtag';
import { pageNameFromPath } from './sanitize';
import { emitAnalytics, labelsFor, type AnalyticsHit } from './track';

export const ANALYTICS_CONSENT_EVENT = 'son-yorum:analytics-consent';

let lastAppearance: AppearanceState | null = null;
/** One appearance snapshot per page load, after consent. */
let snapshotSent = false;
/** Set when consent is withdrawn on a room route; the reload waits until play is not interrupted. */
let reloadPending = false;

function storage(): PrefStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function gtagWindow(): GtagWindow {
  return window as unknown as GtagWindow;
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function browserConsent(): ConsentChoice | null {
  return readConsent(storage());
}

export function browserAnalyticsConfig(): AnalyticsConfig {
  return currentAnalyticsConfig();
}

function currentAppearance(): AppearanceState {
  return {
    theme: readTheme(storage()),
    seasonal: readSeasonal(storage()),
    prefs: readPrefs(storage(), null, reducedMotion()),
    reducedMotion: reducedMotion(),
  };
}

function deliver(hit: AnalyticsHit): void {
  const win = gtagWindow();
  if (!gtagInstalled(win)) return;
  sendGtagEvent(win, hit.measurementId, hit.event, hit.params, hit.labels);
}

function sendHit(
  event: AnalyticsEventName,
  params: Readonly<Record<string, unknown>>,
  dedupeKey: string,
  pathname = window.location.pathname,
): void {
  try {
    emitAnalytics(
      event,
      params,
      {
        config: currentAnalyticsConfig(),
        consent: readConsent(storage()),
        now: Date.now(),
        origin: window.location.origin,
        referrer: document.referrer,
        pathname,
        send: deliver,
      },
      dedupeKey,
    );
  } catch {
    // Measurement never blocks the page.
  }
}

/**
 * Loads gtag.js after consent on a public route, or resumes it, and moves its page-wide labels to
 * this route. Admin, dev tools, and anything without a fixed page name pause it instead.
 */
export function activateMeasurement(pathname: string): void {
  try {
    const config = currentAnalyticsConfig();
    const id = config.gaMeasurementId;
    if (!config.enabled || id === null) return;
    const win = gtagWindow();
    const pageName = pageNameFromPath(pathname);
    if (readConsent(storage()) !== 'accepted' || pageName === null) {
      if (gtagInstalled(win)) setMeasurementPaused(win, id, true);
      return;
    }
    const labels = labelsFor(window.location.origin, pageName, document.referrer);
    if (!gtagInstalled(win)) {
      installGtag(win, document as unknown as GtagDocument, id, labels);
      return;
    }
    regrantGtag(win, id);
    setPageLabels(win, labels);
  } catch {
    // A blocked script leaves play unchanged.
  }
}

/** Called when the analytics host unmounts, which is how the app enters /admin or /dev. */
export function pauseMeasurement(): void {
  try {
    const id = currentAnalyticsConfig().gaMeasurementId;
    const win = gtagWindow();
    if (id !== null && gtagInstalled(win)) setMeasurementPaused(win, id, true);
  } catch {
    // Pausing is best-effort; the page gate still blocks events.
  }
}

export function trackBrowserPage(pathname: string, historyKey: string): void {
  const pageName = pageNameFromPath(pathname);
  if (pageName === null) return;
  sendHit('page_view', { page_name: pageName }, `page:${historyKey}:${pageName}`, pathname);
}

export function trackBrowserAction(
  event: AnalyticsEventName,
  params: Readonly<Record<string, unknown>>,
  dedupeKey: string,
): void {
  sendHit(event, params, dedupeKey);
}

export function syncAppearance(forceSnapshot: boolean): void {
  try {
    const next = currentAppearance();
    if (forceSnapshot || !snapshotSent || lastAppearance === null) {
      sendHit('appearance_preferences', appearanceSnapshot(next), 'appearance-snapshot');
      snapshotSent = true;
    } else {
      const changes = appearanceChanges(lastAppearance, next);
      const now = Date.now();
      changes.forEach((change, index) => {
        const stamp = change.params.theme ?? change.params.value ?? String(index);
        const setting = change.params.setting ?? 'theme';
        sendHit(change.event, change.params, `${change.event}:${setting}:${stamp}:${String(now)}`);
      });
    }
    lastAppearance = next;
  } catch {
    // Preference measurement is optional.
  }
}

/** The page-load snapshot. Later calls in the same load do nothing. */
export function snapshotAppearanceOnce(): void {
  if (snapshotSent) return;
  if (readConsent(storage()) !== 'accepted') return;
  syncAppearance(true);
}

function clearGoogleCookies(): void {
  try {
    const host = window.location.hostname;
    for (const name of googleAnalyticsCookieNames(document.cookie)) {
      for (const value of expireCookieStrings(name, host)) document.cookie = value;
    }
  } catch {
    // Cookie cleanup is best-effort.
  }
}

function isRoomPath(pathname: string): boolean {
  return pathname === '/room' || pathname.startsWith('/room/');
}

function reloadPage(): void {
  try {
    window.location.reload();
  } catch {
    // The pause flag and denied consent still stop every hit.
  }
}

/**
 * After a withdrawal the loaded script is removed by a reload. In a room the reload waits for the
 * next route outside the room, so a game is never interrupted; every hit stays paused meanwhile.
 */
export function reloadIfPending(pathname: string): void {
  if (!reloadPending || isRoomPath(pathname)) return;
  reloadPending = false;
  reloadPage();
}

export function chooseAnalyticsConsent(choice: ConsentChoice): void {
  writeConsent(storage(), choice);
  if (choice === 'rejected') {
    snapshotSent = false;
    lastAppearance = null;
    const id = currentAnalyticsConfig().gaMeasurementId;
    const win = gtagWindow();
    const loaded = gtagInstalled(win);
    if (id !== null) withdrawGtag(win, id);
    clearGoogleCookies();
    window.dispatchEvent(new Event(ANALYTICS_CONSENT_EVENT));
    if (loaded) {
      reloadPending = true;
      reloadIfPending(window.location.pathname);
    }
    return;
  }
  reloadPending = false;
  activateMeasurement(window.location.pathname);
  syncAppearance(true);
  window.dispatchEvent(new Event(ANALYTICS_CONSENT_EVENT));
}

export function watchAppearance(): () => void {
  const onChange = (): void => {
    if (readConsent(storage()) !== 'accepted') return;
    syncAppearance(false);
  };
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener(SEASONAL_CHANGE_EVENT, onChange);
  window.addEventListener(PREFS_CHANGE_EVENT, onChange);
  let media: MediaQueryList | null = null;
  const onMotion = (): void => {
    onChange();
  };
  try {
    media = window.matchMedia('(prefers-reduced-motion: reduce)');
    media.addEventListener('change', onMotion);
  } catch {
    media = null;
  }
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener(SEASONAL_CHANGE_EVENT, onChange);
    window.removeEventListener(PREFS_CHANGE_EVENT, onChange);
    media?.removeEventListener('change', onMotion);
  };
}
