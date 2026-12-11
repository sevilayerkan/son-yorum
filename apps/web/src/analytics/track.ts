import type { AnalyticsConfig } from './config';
import { buildCollectUrl, claimSend, deliverCollect } from './collect';
import type { ConsentChoice } from './consent';
import type { AnalyticsEventName } from './events';
import { pageNameFromPath, type PageName } from './sanitize';

export interface TrackContext {
  config: AnalyticsConfig;
  consent: ConsentChoice | null;
  now: number;
  origin: string;
  referrer: string;
  pathname: string;
  clientId: string;
  sessionId: string;
  sequence: number;
  send: (url: string) => void;
}

/** Returns the collect URL when a hit is sent. Consent, config, and the page gate come first. */
export function emitAnalytics(
  event: AnalyticsEventName,
  params: Readonly<Record<string, unknown>>,
  ctx: TrackContext,
  dedupeKey: string,
): string | null {
  try {
    if (!ctx.config.enabled || ctx.config.gaMeasurementId === null) return null;
    if (ctx.consent !== 'accepted') return null;
    const pageName: PageName | null = pageNameFromPath(ctx.pathname);
    if (pageName === null) return null;
    if (!claimSend(dedupeKey, ctx.now)) return null;
    const url = buildCollectUrl({
      measurementId: ctx.config.gaMeasurementId,
      event,
      params,
      origin: ctx.origin,
      pageName,
      referrer: ctx.referrer,
      clientId: ctx.clientId,
      sessionId: ctx.sessionId,
      sequence: ctx.sequence,
    });
    if (url === null) return null;
    deliverCollect(url, ctx.send);
    return url;
  } catch {
    return null;
  }
}

let memory: { clientId: string; sessionId: string; sequence: number } | null = null;

export function ephemeralCollectIds(now: number): {
  clientId: string;
  sessionId: string;
  sequence: number;
} {
  if (memory === null) {
    const sessionId = String(now);
    const prefix = String(Math.floor(Math.random() * 1_000_000_000) + 1_000_000_000);
    memory = { clientId: `${prefix}.${sessionId}`, sessionId, sequence: 0 };
  }
  memory.sequence += 1;
  return {
    clientId: memory.clientId,
    sessionId: memory.sessionId,
    sequence: memory.sequence,
  };
}

export function resetEphemeralCollectIds(): void {
  memory = null;
}
