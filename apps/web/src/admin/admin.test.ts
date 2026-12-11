import { describe, expect, it } from 'vitest';
import { pageNameFromPath } from '../analytics/sanitize.js';
import { cloudflareRouteAllowed } from '../analytics/cloudflare.js';
import { formatPercent } from './format.js';
import { dashboardColumns } from './layout.js';
import { VisiblePoll } from './poll.js';
import { queryString, utcWindow } from './ranges.js';

describe('admin dashboard helpers', () => {
  it('builds UTC windows and leaves an open range unfiltered', () => {
    const now = new Date('2099-06-15T18:00:00.000Z');
    expect(utcWindow('today', now, { from: '', to: '' })).toEqual({
      from: '2099-06-15',
      to: '2099-06-16',
    });
    expect(utcWindow('7d', now, { from: '', to: '' })).toEqual({
      from: '2099-06-09',
      to: '2099-06-16',
    });
    expect(utcWindow('all', now, { from: '', to: '' })).toEqual({ from: null, to: null });
    expect(utcWindow('custom', now, { from: '2099-06-01', to: '2099-06-02' })).toEqual({
      from: '2099-06-01',
      to: '2099-06-03',
    });
    expect(utcWindow('custom', now, { from: '2099-06-03', to: '2099-06-01' })).toBeNull();
    expect(queryString({ from: null, to: null }, 'multiplayer')).toBe('mode=multiplayer');
  });

  it('shows a dash for a missing rate and stacks columns on a phone', () => {
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(0)).toContain('0');
    expect(dashboardColumns(360)).toBe(1);
    expect(dashboardColumns(1280)).toBe(2);
  });

  it('clears polling when the system panel is hidden', () => {
    const timers: Array<() => void> = [];
    const cleared: number[] = [];
    let id = 0;
    const poll = new VisiblePoll(
      () => undefined,
      15_000,
      (tick) => {
        timers.push(tick);
        id += 1;
        return id;
      },
      (timer) => {
        cleared.push(timer as number);
      },
    );
    poll.setVisible(true);
    poll.setVisible(true);
    expect(timers).toHaveLength(1);
    poll.setVisible(false);
    expect(cleared).toEqual([1]);
    poll.stop();
    expect(cleared).toEqual([1]);
  });

  it('calls the browser timer with the global receiver', () => {
    let calledOnGlobal = false;
    function schedule(this: unknown) {
      calledOnGlobal = this === globalThis;
      return 7;
    }
    const poll = new VisiblePoll(
      () => undefined,
      15_000,
      schedule,
      () => undefined,
    );
    poll.setVisible(true);
    expect(calledOnGlobal).toBe(true);
    poll.stop();
  });

  it('keeps the admin route out of browser analytics', () => {
    expect(pageNameFromPath('/admin')).toBeNull();
    expect(cloudflareRouteAllowed('/admin')).toBe(false);
  });
});
