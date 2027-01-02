/** Public contact facts. The form does not send mail; this address is for writing directly. */
export const DEVELOPER_EMAIL = 'notdepressedeveloper@gmail.com';

export const DEVELOPER_SITE = 'https://notdepressedeveloper.github.io/tr/';

/** The developer's blog, by interface language. */
export const BLOG_URL = {
  tr: 'https://notdepressed.dev/tr/blog/',
  en: 'https://notdepressed.dev/en/blog/',
} as const;

/** How the game was made, by interface language. */
export const GAME_STORY_URL = {
  tr: 'https://notdepressed.dev/tr/blog/vibe-coding-deneyimim/',
  en: 'https://notdepressed.dev/en/blog/my-vibe-coding-experience/',
} as const;

/** Public source code and issue list. Pull requests are not accepted for now. */
export const SOURCE_URL = 'https://github.com/sevilayerkan/son-yorum';
export const ISSUES_URL = `${SOURCE_URL}/issues`;

/** Feedback rows older than this are deleted. Not a legal retention claim. */
export const FEEDBACK_RETENTION_DAYS = 365;
