import type { AnalyticsConfig } from './config';
import type { ConsentChoice } from './consent';
import { sanitizeEventParams, type AnalyticsEventName } from './events';
import type { PageLabels } from './gtag';
import { pageLocation, pageNameFromPath, pageReferrer, type PageName } from './sanitize';

export interface AnalyticsHit {
  measurementId: string;
  event: AnalyticsEventName;
  /** Allowlisted keys and values only. */
  params: Record<string, string>;
  pageName: PageName;
  labels: PageLabels;
}

export interface TrackContext {
  config: AnalyticsConfig;
  consent: ConsentChoice | null;
  now: number;
  origin: string;
  /** Raw referrer. It is sanitized here before it can reach a hit. */
  referrer: string;
  pathname: string;
  send: (hit: AnalyticsHit) => void;
}

const recent = new Map<string, number>();

/** Drops a repeat of the same key inside one second. The key stays in memory and is not sent. */
export function claimSend(key: string, now: number): boolean {
  const previous = recent.get(key);
  if (previous !== undefined && now - previous < 1_000) return false;
  recent.set(key, now);
  if (recent.size > 200) {
    const oldest = recent.keys().next().value;
    if (oldest !== undefined) recent.delete(oldest);
  }
  return true;
}

export function resetTrackState(): void {
  recent.clear();
}

export function labelsFor(origin: string, pageName: PageName, referrer: string): PageLabels {
  return { location: pageLocation(origin, pageName), referrer: pageReferrer(origin, referrer) };
}

/** Returns the hit when one is sent. Consent, config, and the page gate come first. */
export function emitAnalytics(
  event: AnalyticsEventName,
  params: Readonly<Record<string, unknown>>,
  ctx: TrackContext,
  dedupeKey: string,
): AnalyticsHit | null {
  try {
    if (!ctx.config.enabled || ctx.config.gaMeasurementId === null) return null;
    if (ctx.consent !== 'accepted') return null;
    const pageName = pageNameFromPath(ctx.pathname);
    if (pageName === null) return null;
    if (!claimSend(dedupeKey, ctx.now)) return null;
    const hit: AnalyticsHit = {
      measurementId: ctx.config.gaMeasurementId,
      event,
      params: sanitizeEventParams(event, params),
      pageName,
      labels: labelsFor(ctx.origin, pageName, ctx.referrer),
    };
    try {
      ctx.send(hit);
    } catch {
      // Measurement must not break navigation or play.
    }
    return hit;
  } catch {
    return null;
  }
}
