import { describe, expect, it } from 'vitest';
import { fillActivityDays, parseAnalyticsQuery, parseFeedbackQuery } from './query.js';
import { AdminSessions } from './session.js';

describe('admin query', () => {
  it('accepts an open range and a half-open UTC window', () => {
    expect(parseAnalyticsQuery(new URLSearchParams('mode=all'))).toEqual({
      from: null,
      to: null,
      mode: 'all',
    });
    const parsed = parseAnalyticsQuery(
      new URLSearchParams('from=2099-01-01&to=2099-01-03&mode=single'),
    );
    expect(parsed?.from?.toISOString()).toBe('2099-01-01T00:00:00.000Z');
    expect(parsed?.to?.toISOString()).toBe('2099-01-03T00:00:00.000Z');
    expect(parsed?.mode).toBe('single');
  });

  it('rejects a bad mode, a reversed range, and a partial range', () => {
    expect(parseAnalyticsQuery(new URLSearchParams('mode=solo'))).toBeNull();
    expect(parseAnalyticsQuery(new URLSearchParams('from=2099-02-02&to=2099-02-02'))).toBeNull();
    expect(parseAnalyticsQuery(new URLSearchParams('from=2099-02-02'))).toBeNull();
    expect(parseAnalyticsQuery(new URLSearchParams('from=2099-02-31&to=2099-03-01'))).toBeNull();
  });

  it('fills empty days only inside a bounded window', () => {
    const from = new Date('2099-01-01T00:00:00.000Z');
    const to = new Date('2099-01-03T00:00:00.000Z');
    expect(
      fillActivityDays([{ day: '2099-01-02', started: 1, completed: 0, abandoned: 0 }], from, to),
    ).toEqual([
      { day: '2099-01-01', started: 0, completed: 0, abandoned: 0 },
      { day: '2099-01-02', started: 1, completed: 0, abandoned: 0 },
    ]);
    expect(
      fillActivityDays([{ day: '2099-01-02', started: 1, completed: 0, abandoned: 0 }], null, null),
    ).toEqual([{ day: '2099-01-02', started: 1, completed: 0, abandoned: 0 }]);
  });

  it('bounds feedback pages', () => {
    expect(parseFeedbackQuery(new URLSearchParams('category=bug&limit=2&offset=0'))).toMatchObject({
      category: 'bug',
      limit: 2,
      offset: 0,
    });
    expect(parseFeedbackQuery(new URLSearchParams('limit=500'))).toBeNull();
    expect(parseFeedbackQuery(new URLSearchParams('category=secret'))).toBeNull();
  });
});

describe('admin sessions', () => {
  it('expires a session and forgets it', () => {
    let now = 1_000_000;
    const sessions = new AdminSessions(() => now);
    const opened = sessions.open();
    expect(opened).not.toBeNull();
    if (opened === null) return;
    expect(sessions.read(opened.id)?.csrf).toBe(opened.csrf);
    now += 2 * 60 * 60 * 1000 + 1;
    expect(sessions.read(opened.id)).toBeNull();
  });
});
