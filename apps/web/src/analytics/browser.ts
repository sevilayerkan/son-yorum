import { PREFS_CHANGE_EVENT, readPrefs, type PrefStorage } from '../game/table/prefs';
import { readSeasonal, SEASONAL_CHANGE_EVENT } from '../theme/seasonal';
import { readTheme, THEME_CHANGE_EVENT } from '../theme/themes';
import { appearanceChanges, appearanceSnapshot, type AppearanceState } from './appearance';
import {
  cloudflareRouteAllowed,
  mountCloudflareFrame,
  removeCloudflareFrame,
  type FrameDocument,
} from './cloudflare';
import { currentAnalyticsConfig, type AnalyticsConfig } from './config';
import {
  googleAnalyticsCookieNames,
  readConsent,
  writeConsent,
  type ConsentChoice,
} from './consent';
import type { AnalyticsEventName } from './events';
import { pageNameFromPath } from './sanitize';
import { emitAnalytics, ephemeralCollectIds } from './track';

export const ANALYTICS_CONSENT_EVENT = 'son-yorum:analytics-consent';

let lastAppearance: AppearanceState | null = null;
let snapshotSent = false;

function storage(): PrefStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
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

function context(pathname: string): Parameters<typeof emitAnalytics>[2] {
  const ids = ephemeralCollectIds(Date.now());
  return {
    config: currentAnalyticsConfig(),
    consent: readConsent(storage()),
    now: Date.now(),
    origin: window.location.origin,
    referrer: document.referrer,
    pathname,
    clientId: ids.clientId,
    sessionId: ids.sessionId,
    sequence: ids.sequence,
    send: deliver,
  };
}

function sendHit(
  event: AnalyticsEventName,
  params: Readonly<Record<string, unknown>>,
  dedupeKey: string,
  pathname = window.location.pathname,
): void {
  try {
    emitAnalytics(event, params, context(pathname), dedupeKey);
  } catch {
    // Measurement never blocks the page.
  }
}

function deliver(url: string): void {
  void fetch(url, { method: 'GET', mode: 'no-cors', keepalive: true, credentials: 'omit' }).catch(
    () => undefined,
  );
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

function clearGoogleCookies(): void {
  try {
    for (const name of googleAnalyticsCookieNames(document.cookie)) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    }
  } catch {
    // Cookie cleanup is best-effort.
  }
}

export function refreshCloudflareFrame(): void {
  try {
    const config = currentAnalyticsConfig();
    const consent = readConsent(storage());
    const token = config.cfToken;
    if (
      !config.enabled ||
      consent !== 'accepted' ||
      token === null ||
      !cloudflareRouteAllowed(window.location.pathname, window.location.search)
    ) {
      removeCloudflareFrame(document as unknown as FrameDocument);
      return;
    }
    mountCloudflareFrame(document as unknown as FrameDocument, token);
  } catch {
    // A failed frame leaves play unchanged.
  }
}

export function chooseAnalyticsConsent(choice: ConsentChoice): void {
  writeConsent(storage(), choice);
  if (choice === 'rejected') {
    snapshotSent = false;
    lastAppearance = null;
    removeCloudflareFrame(document as unknown as FrameDocument);
    clearGoogleCookies();
  } else {
    syncAppearance(true);
    refreshCloudflareFrame();
  }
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
