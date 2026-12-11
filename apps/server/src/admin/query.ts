import type { AnalyticsFilter } from '../analytics/report.js';
import { FEEDBACK_CATEGORIES, type feedbackSchema } from '@son-yorum/shared';
import type { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_MS = 400 * DAY_MS;

export function parseAnalyticsQuery(search: URLSearchParams): AnalyticsFilter | null {
  const mode = search.get('mode') ?? 'all';
  if (mode !== 'all' && mode !== 'multiplayer' && mode !== 'single') return null;
  const fromRaw = search.get('from');
  const toRaw = search.get('to');
  if (fromRaw === null && toRaw === null) return { from: null, to: null, mode };
  if (fromRaw === null || toRaw === null) return null;
  const from = utcDay(fromRaw);
  const to = utcDay(toRaw);
  if (from === null || to === null || from.getTime() >= to.getTime()) return null;
  if (to.getTime() - from.getTime() > MAX_SPAN_MS) return null;
  return { from, to, mode };
}

export interface FeedbackQuery {
  category: z.output<typeof feedbackSchema>['category'] | null;
  from: Date | null;
  to: Date | null;
  limit: number;
  offset: number;
}

export function parseFeedbackQuery(search: URLSearchParams): FeedbackQuery | null {
  const filter = parseAnalyticsQuery(search);
  if (filter === null) return null;
  const categoryRaw = search.get('category');
  let category: FeedbackQuery['category'] = null;
  if (categoryRaw !== null && categoryRaw !== '' && categoryRaw !== 'all') {
    if (!(FEEDBACK_CATEGORIES as readonly string[]).includes(categoryRaw)) return null;
    category = categoryRaw as Exclude<FeedbackQuery['category'], null>;
  }
  const limit = intParam(search.get('limit'), 20);
  const offset = intParam(search.get('offset'), 0);
  if (
    limit === null ||
    offset === null ||
    limit < 1 ||
    limit > 50 ||
    offset < 0 ||
    offset > 10_000
  ) {
    return null;
  }
  return { category, from: filter.from, to: filter.to, limit, offset };
}

function intParam(raw: string | null, fallback: number): number | null {
  if (raw === null || raw === '') return fallback;
  if (!/^\d+$/.test(raw)) return null;
  return Number(raw);
}

function utcDay(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export interface ActivityDay {
  day: string;
  started: number;
  completed: number;
  abandoned: number;
}

/** Fills true zeros inside a bounded UTC window. An open-ended range keeps only observed days. */
export function fillActivityDays(
  rows: readonly ActivityDay[],
  from: Date | null,
  to: Date | null,
): ActivityDay[] {
  const sorted = [...rows].sort((left, right) => left.day.localeCompare(right.day));
  if (from === null || to === null) return sorted;
  const span = to.getTime() - from.getTime();
  if (span <= 0 || span > MAX_SPAN_MS) return sorted;
  const byDay = new Map(sorted.map((row) => [row.day, row]));
  const filled: ActivityDay[] = [];
  for (let cursor = from.getTime(); cursor < to.getTime(); cursor += DAY_MS) {
    const day = new Date(cursor).toISOString().slice(0, 10);
    filled.push(byDay.get(day) ?? { day, started: 0, completed: 0, abandoned: 0 });
  }
  return filled;
}
