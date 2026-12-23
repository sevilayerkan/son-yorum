import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@son-yorum/shared';

export const PAGE_NAMES = [
  'home',
  'create_room',
  'join_room',
  'solo_setup',
  'lobby',
  'play',
  'results',
  'how_to_play',
  'cards',
  'faq',
  'about',
  'contact',
  'privacy',
  'terms',
  'changelog',
  'not_found',
] as const;

export type PageName = (typeof PAGE_NAMES)[number];

const PUBLIC_PATHS = new Map<string, PageName>([
  ['/', 'home'],
  ['/create', 'create_room'],
  ['/join', 'join_room'],
  ['/solo', 'solo_setup'],
  ['/rules', 'how_to_play'],
  ['/cards', 'cards'],
  ['/faq', 'faq'],
  ['/about', 'about'],
  ['/contact', 'contact'],
  ['/privacy', 'privacy'],
  ['/terms', 'terms'],
  ['/changelog', 'changelog'],
]);

const PAGE_NAME_SET = new Set<string>(PAGE_NAMES);

function isRoomCode(value: string): boolean {
  if (value.length !== ROOM_CODE_LENGTH) return false;
  return Array.from(value).every((character) => ROOM_CODE_ALPHABET.includes(character));
}

/** Fixed route name. Admin and dev tools are excluded. The room code is never part of the name. */
export function pageNameFromPath(pathname: string): PageName | null {
  const path = pathname.split('?')[0]?.split('#')[0] ?? '/';
  const normalized = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  if (normalized === '/admin' || normalized.startsWith('/admin/')) return null;
  if (normalized === '/dev' || normalized.startsWith('/dev/')) return null;
  const known = PUBLIC_PATHS.get(normalized);
  if (known !== undefined) return known;
  const room = /^\/room\/([^/]+)(?:\/(play|results))?$/.exec(normalized);
  if (room === null) return normalized === '/' ? 'home' : 'not_found';
  if (room[2] === 'play') return 'play';
  if (room[2] === 'results') return 'results';
  return 'lobby';
}

export function isAdminPath(pathname: string): boolean {
  const path = pathname.split('?')[0] ?? '';
  return path === '/admin' || path.startsWith('/admin/');
}

function safeOrigin(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username !== '' || url.password !== '') return null;
    if (url.pathname !== '/' && url.pathname !== '') return null;
    if (url.search !== '' || url.hash !== '') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** A label URL. It uses the fixed page name and drops the real path, query, and room code. */
export function pageLocation(origin: string, pageName: PageName): string {
  const base = safeOrigin(origin) ?? 'https://analytics.invalid';
  return `${base}/a/${pageName}`;
}

/** The page referrer sent with a hit: a sanitized public referrer, or the site root. Never empty. */
export function pageReferrer(origin: string, referrer: string): string {
  const clean = sanitizeReferrer(referrer);
  if (clean !== '') return clean;
  return `${safeOrigin(origin) ?? 'https://analytics.invalid'}/`;
}

function pathHasPrivateSegment(pathname: string): boolean {
  if (pathname.includes('/room/')) return true;
  return pathname.split('/').some((segment) => isRoomCode(segment));
}

/** Drops referrers that carry a room path, a join code, or a query string. */
export function sanitizeReferrer(value: string): string {
  if (value.trim() === '') return '';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  if (url.search !== '' || url.hash !== '') return '';
  if (pathHasPrivateSegment(url.pathname)) return '';
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return '';
  if (url.pathname === '/dev' || url.pathname.startsWith('/dev/')) return '';
  const known = PUBLIC_PATHS.has(url.pathname) || url.pathname === '/';
  if (!known) return '';
  return `${url.origin}${url.pathname}`;
}

export function isPageName(value: string): value is PageName {
  return PAGE_NAME_SET.has(value);
}
