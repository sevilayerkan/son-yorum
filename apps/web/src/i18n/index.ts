import { useSyncExternalStore } from 'react';
import { ITCH_BUILD } from '../site/build';
import { EN } from './en';

export type Language = 'tr' | 'en';

export const LANGUAGE_STORAGE_KEY = 'son-yorum:language';

/** Turkish on the site. The itch.io package meets mostly foreign players, so it starts in English. */
const DEFAULT_LANGUAGE: Language = ITCH_BUILD ? 'en' : 'tr';

/** The player's own choice wins over the default. */
export function startLanguage(saved: string | null, fallback: Language): Language {
  return saved === 'tr' || saved === 'en' ? saved : fallback;
}

function stored(): Language {
  try {
    return startLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY), DEFAULT_LANGUAGE);
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

let current: Language = stored();
const listeners = new Set<() => void>();

function applyToDocument(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}
applyToDocument();

export function getLanguage(): Language {
  return current;
}

/** Interface language of this browser. It never changes what other players see. */
export function setLanguage(next: Language): void {
  current = next;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
    // Storage can be blocked. The choice then lasts until the page closes.
  }
  applyToDocument();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Re-renders the caller when the language changes. The app root uses it, so every screen follows. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, getLanguage);
}

/**
 * The Turkish text is the key, so Turkish needs no table and a missing translation shows Turkish.
 * `{0}`, `{1}` take the arguments in order. `##note` after a key separates two meanings of one text.
 * An English entry may be `one|many`; the first argument picks the form.
 */
export function t(text: string, ...args: readonly (string | number)[]): string {
  let out = text;
  if (current === 'en') {
    const entry = EN[text] ?? text;
    const split = entry.indexOf('|');
    if (split < 0) out = entry;
    else out = String(args[0]) === '1' ? entry.slice(0, split) : entry.slice(split + 1);
  }
  out = out.replace(/##.*$/s, '');
  return args.length === 0
    ? out
    : out.replace(/\{(\d+)\}/g, (hole, index: string) => String(args[Number(index)] ?? hole));
}
