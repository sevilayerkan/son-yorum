/**
 * Official Google tag (gtag.js), loaded only after the visitor accepts measurement (basic consent
 * mode). Nothing here runs before consent: no script, no dataLayer, no cookie.
 *
 * Every hit carries a fixed label URL instead of the real address, so automatic events
 * (session_start, first_visit, user_engagement) never see a room path, a code, or a query string.
 * Enhanced measurement must stay off in the GA4 stream settings; it cannot be disabled from code.
 */

export const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js';
export const GTAG_SCRIPT_ID = 'sy-gtag';
export const PAGE_TITLE = 'Son Yorum';

export type GtagCommand = readonly unknown[];

export interface GtagWindow {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
}

export interface ScriptElement {
  id: string;
  async: boolean;
  src: string;
}

export interface GtagDocument {
  getElementById(id: string): unknown;
  createElement(tag: 'script'): ScriptElement;
  head: { appendChild(node: ScriptElement): unknown };
}

export interface PageLabels {
  /** `{origin}/a/{page_name}`: never the real path. */
  location: string;
  /** A sanitized referrer, or the site root. Never empty, so gtag cannot fall back to document.referrer. */
  referrer: string;
}

export function disableFlag(measurementId: string): string {
  return `ga-disable-${measurementId}`;
}

function push(win: GtagWindow, ...args: unknown[]): void {
  win.gtag?.(...args);
}

export function gtagInstalled(win: GtagWindow): boolean {
  return typeof win.gtag === 'function';
}

/**
 * Queues consent, fixed labels and config, then adds the script once. Returns false when the tag
 * was already installed. The labels are set before `js` and `config`, as Google's reference asks.
 */
export function installGtag(
  win: GtagWindow,
  doc: GtagDocument,
  measurementId: string,
  labels: PageLabels,
): boolean {
  if (gtagInstalled(win)) return false;
  const layer = win.dataLayer ?? [];
  win.dataLayer = layer;
  win.gtag = function gtag() {
    // gtag.js reads the Arguments object itself, not an array copy.
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  win[disableFlag(measurementId)] = false;
  push(win, 'consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  push(win, 'consent', 'update', { analytics_storage: 'granted' });
  push(win, 'set', {
    page_location: labels.location,
    page_referrer: labels.referrer,
    page_title: PAGE_TITLE,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  push(win, 'js', new Date());
  push(win, 'config', measurementId, {
    send_page_view: false,
    // Host-only cookies on this site's own name, so withdrawal can remove them reliably.
    cookie_domain: 'none',
    cookie_flags: 'SameSite=Lax;Secure',
  });
  if (doc.getElementById(GTAG_SCRIPT_ID) === null) {
    const script = doc.createElement('script');
    script.id = GTAG_SCRIPT_ID;
    script.async = true;
    script.src = `${GTAG_SRC}?id=${encodeURIComponent(measurementId)}`;
    doc.head.appendChild(script);
  }
  return true;
}

/** Updates the page-wide labels. Automatic events sent later reuse them. */
export function setPageLabels(win: GtagWindow, labels: PageLabels): void {
  push(win, 'set', {
    page_location: labels.location,
    page_referrer: labels.referrer,
    page_title: PAGE_TITLE,
  });
}

export function sendGtagEvent(
  win: GtagWindow,
  measurementId: string,
  event: string,
  params: Readonly<Record<string, string>>,
  labels: PageLabels,
): void {
  setPageLabels(win, labels);
  push(win, 'event', event, {
    ...params,
    page_location: labels.location,
    page_referrer: labels.referrer,
    page_title: PAGE_TITLE,
    send_to: measurementId,
  });
}

/** Google's documented opt-out flag. True stops every hit, automatic ones included. */
export function setMeasurementPaused(
  win: GtagWindow,
  measurementId: string,
  paused: boolean,
): void {
  win[disableFlag(measurementId)] = paused;
}

/** Consent given again in the same page load, after a withdrawal. */
export function regrantGtag(win: GtagWindow, measurementId: string): void {
  push(win, 'consent', 'update', { analytics_storage: 'granted' });
  setMeasurementPaused(win, measurementId, false);
}

/** Withdrawal: deny storage and pause every hit. The caller clears cookies and reloads. */
export function withdrawGtag(win: GtagWindow, measurementId: string): void {
  if (gtagInstalled(win)) push(win, 'consent', 'update', { analytics_storage: 'denied' });
  setMeasurementPaused(win, measurementId, true);
}
