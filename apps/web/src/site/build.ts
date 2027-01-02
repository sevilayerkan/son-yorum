import { SITE_ORIGIN } from './seo';

/** The itch.io package: it runs in an iframe, from a subfolder of another site. */
export const ITCH_BUILD = import.meta.env.MODE === 'itch';

/** Address of a file in `public/`. The itch.io package is not served from the root. */
export function publicFile(path: string, base: string = import.meta.env.BASE_URL): string {
  return `${base}${path}`;
}

/** Invites always open a page that friends can reach, so itch.io players share the site's link. */
export function inviteLink(
  code: string,
  origin: string = ITCH_BUILD ? SITE_ORIGIN : window.location.origin,
): string {
  return `${origin}/join?code=${code}`;
}
