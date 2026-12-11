import type { AnalyticsEventName } from './events';
import { sanitizeEventParams } from './events';
import { pageLocation, sanitizeReferrer, type PageName } from './sanitize';

const COLLECT_ORIGIN = 'https://www.google-analytics.com/g/collect';

export interface CollectHit {
  measurementId: string;
  event: AnalyticsEventName;
  params: Readonly<Record<string, unknown>>;
  origin: string;
  pageName: PageName;
  referrer: string;
  clientId: string;
  sessionId: string;
  sequence: number;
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

export function resetCollectState(): void {
  recent.clear();
}

export function buildCollectUrl(hit: CollectHit): string | null {
  const params = sanitizeEventParams(hit.event, hit.params);
  if (!/^[0-9.]{8,40}$/.test(hit.clientId)) return null;
  if (!/^[0-9]{8,20}$/.test(hit.sessionId)) return null;
  const query = new URLSearchParams({
    v: '2',
    tid: hit.measurementId,
    cid: hit.clientId,
    sid: hit.sessionId,
    _s: String(hit.sequence),
    en: hit.event,
    dl: pageLocation(hit.origin, hit.pageName),
    dr: sanitizeReferrer(hit.referrer),
    dt: 'Son Yorum',
    ul: 'tr',
    npa: '1',
  });
  for (const [key, value] of Object.entries(params)) query.set(`ep.${key}`, value);
  return `${COLLECT_ORIGIN}?${query.toString()}`;
}

export function deliverCollect(url: string, send: (url: string) => void = browserSend): void {
  try {
    send(url);
  } catch {
    // Measurement must not break navigation or play.
  }
}

function browserSend(url: string): void {
  void fetch(url, { method: 'GET', mode: 'no-cors', keepalive: true, credentials: 'omit' }).catch(
    () => undefined,
  );
}
