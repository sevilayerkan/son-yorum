import { THEME_IDS } from '../theme/themes';
import { PAGE_NAMES, type PageName } from './sanitize';

export const ANALYTICS_EVENTS = [
  'page_view',
  'room_created',
  'room_joined',
  'game_started',
  'game_completed',
  'rematch_started',
  'feedback_submitted',
  'appearance_preferences',
  'theme_changed',
  'appearance_setting_changed',
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

const PAGE = new Set<string>(PAGE_NAMES);
const MODE = new Set(['multiplayer', 'single']);
const THEME = new Set<string>(THEME_IDS);
const SWITCH = new Set(['on', 'off']);
const VOLUME = new Set(['muted', 'low', 'medium', 'high']);
const YES = new Set(['yes', 'no']);
const SETTING = new Set(['snow', 'lights', 'decor', 'sound', 'motion', 'volume', 'reduced_motion']);
const SETTING_VALUE = new Set([...SWITCH, ...VOLUME]);

const ALLOWED: Record<AnalyticsEventName, Record<string, Set<string>>> = {
  page_view: { page_name: PAGE },
  room_created: { mode: MODE },
  room_joined: { mode: MODE },
  game_started: { mode: MODE },
  game_completed: { mode: MODE },
  rematch_started: { mode: MODE },
  feedback_submitted: {},
  appearance_preferences: {
    snapshot: new Set(['yes']),
    theme: THEME,
    snow: SWITCH,
    lights: SWITCH,
    decor: SWITCH,
    sound: SWITCH,
    motion: SWITCH,
    reduced_motion: SWITCH,
    volume_range: VOLUME,
    matches_defaults: YES,
    seasonal_independent: YES,
  },
  theme_changed: { snapshot: new Set(['no']), theme: THEME },
  appearance_setting_changed: {
    snapshot: new Set(['no']),
    setting: SETTING,
    value: SETTING_VALUE,
  },
};

export function isAnalyticsEvent(value: string): value is AnalyticsEventName {
  return Object.prototype.hasOwnProperty.call(ALLOWED, value);
}

/** Keeps only allowlisted keys and values. Everything else is dropped. */
export function sanitizeEventParams(
  event: AnalyticsEventName,
  params: Readonly<Record<string, unknown>>,
): Record<string, string> {
  const allowed = ALLOWED[event];
  const clean: Record<string, string> = {};
  for (const [key, values] of Object.entries(allowed)) {
    const raw = params[key];
    if (typeof raw !== 'string') continue;
    if (!values.has(raw)) continue;
    clean[key] = raw;
  }
  return clean;
}

export type { PageName };
