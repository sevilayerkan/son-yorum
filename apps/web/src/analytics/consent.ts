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

/** Google's own cookie names. This app does not create a separate browser id. */
export function googleAnalyticsCookieNames(header: string): string[] {
  const names: string[] = [];
  for (const part of header.split(';')) {
    const name = part.trim().split('=')[0]?.trim() ?? '';
    if (name === '_ga' || name.startsWith('_ga_')) names.push(name);
  }
  return names;
}
