import type { PrefStorage } from '../game/table/prefs';

export const CONSENT_KEY = 'son-yorum:analytics-consent';

export type ConsentChoice = 'accepted' | 'rejected';

export function readConsent(storage: PrefStorage | null): ConsentChoice | null {
  try {
    const value = storage?.getItem(CONSENT_KEY);
    if (value === 'accepted' || value === 'rejected') return value;
    return null;
  } catch {
    return null;
  }
}

export function writeConsent(storage: PrefStorage | null, choice: ConsentChoice): void {
  if (storage === null) return;
  try {
    storage.setItem(CONSENT_KEY, choice);
  } catch {
    // The choice stays in memory for this page.
  }
}

/**
 * Every Domain value a Google cookie for this host could have been written with: host-only, the
 * host itself, and each parent domain. Single-label hosts such as localhost get host-only only.
 */
export function cookieDomains(hostname: string): string[] {
  const host = hostname.trim().toLowerCase();
  const domains = [''];
  const labels = host.split('.').filter((label) => label.length > 0);
  if (labels.length < 2) return domains;
  for (let index = 0; index < labels.length - 1; index += 1) {
    domains.push(labels.slice(index).join('.'));
  }
  return domains;
}

/** Cookie strings that expire one Google cookie on every candidate domain. */
export function expireCookieStrings(name: string, hostname: string): string[] {
  return cookieDomains(hostname).map((domain) =>
    domain === ''
      ? `${name}=; Max-Age=0; path=/; SameSite=Lax`
      : `${name}=; Max-Age=0; path=/; domain=${domain}; SameSite=Lax`,
  );
}

/** Google's own cookie names. This app does not create a separate browser id. */
export function googleAnalyticsCookieNames(header: string): string[] {
  const names: string[] = [];
  for (const part of header.split(';')) {
    const name = part.trim().split('=')[0]?.trim() ?? '';
    if (name === '_ga' || name.startsWith('_ga_')) names.push(name);
  }
  return names;
}
