import { isValidCfToken } from './config';
import { isAdminPath, pageNameFromPath } from './sanitize';

export const CLOUDFLARE_BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
export const CLOUDFLARE_FRAME_ID = 'sy-cf-frame';

export interface FrameElement {
  id: string;
  title: string;
  hidden: boolean;
  sandbox: string;
  referrerPolicy: string;
  srcdoc: string;
  setAttribute(name: string, value: string): void;
  remove(): void;
}

export interface FrameDocument {
  getElementById(id: string): FrameElement | null;
  createElement(tag: 'iframe'): FrameElement;
  body: { appendChild(node: FrameElement): unknown };
}

/**
 * Isolated document for the beacon. Cloudflare's beacon sends the document URL and can follow SPA
 * navigations. This app has no path-redaction option in that script, so the beacon runs in a
 * sandboxed srcdoc frame whose URL is about:srcdoc. Automatic dashboard injection would put the
 * same script on /room/:code and must stay off.
 */
export function cloudflareFrameHtml(token: string): string | null {
  if (!isValidCfToken(token)) return null;
  return `<!doctype html><html lang="tr"><head><meta name="referrer" content="no-referrer"><title>Ölçüm</title></head><body><script type="module" src="${CLOUDFLARE_BEACON_SRC}" data-cf-beacon='{"token":"${token}","spa":false}'></script></body></html>`;
}

/**
 * Public pages only. Room routes and a join link that still carries `code` stay out, because the
 * beacon has no documented way to redact the parent URL.
 */
export function cloudflareRouteAllowed(pathname: string, search = ''): boolean {
  if (isAdminPath(pathname)) return false;
  if (pathname === '/dev' || pathname.startsWith('/dev/')) return false;
  if (pathname === '/room' || pathname.startsWith('/room/')) return false;
  if (search.includes('code=')) return false;
  const name = pageNameFromPath(pathname);
  if (
    name === null ||
    name === 'not_found' ||
    name === 'lobby' ||
    name === 'play' ||
    name === 'results'
  ) {
    return false;
  }
  return true;
}

export function mountCloudflareFrame(doc: FrameDocument, token: string): boolean {
  try {
    if (doc.getElementById(CLOUDFLARE_FRAME_ID) !== null) return false;
    const html = cloudflareFrameHtml(token);
    if (html === null) return false;
    const frame = doc.createElement('iframe');
    frame.id = CLOUDFLARE_FRAME_ID;
    frame.title = 'Kullanım ölçümü';
    frame.hidden = true;
    frame.sandbox = 'allow-scripts';
    frame.referrerPolicy = 'no-referrer';
    frame.srcdoc = html;
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('tabindex', '-1');
    doc.body.appendChild(frame);
    return true;
  } catch {
    return false;
  }
}

export function removeCloudflareFrame(doc: Pick<FrameDocument, 'getElementById'>): void {
  try {
    doc.getElementById(CLOUDFLARE_FRAME_ID)?.remove();
  } catch {
    // Removing the frame is best-effort.
  }
}
