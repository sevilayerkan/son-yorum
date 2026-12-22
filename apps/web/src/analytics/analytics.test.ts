import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../game/table/prefs.js';
import { appearanceChanges, appearanceSnapshot, volumeRange } from './appearance.js';
import type { AppearanceState } from './appearance.js';
import {
  cloudflareFrameHtml,
  cloudflareRouteAllowed,
  mountCloudflareFrame,
  removeCloudflareFrame,
  type FrameDocument,
  type FrameElement,
} from './cloudflare.js';
import { deliverCollect, resetCollectState, claimSend } from './collect.js';
import { resolveAnalyticsConfig } from './config.js';
import { googleAnalyticsCookieNames, readConsent, writeConsent } from './consent.js';
import { sanitizeEventParams } from './events.js';
import { pageLocation, pageNameFromPath, sanitizeReferrer } from './sanitize.js';
import { emitAnalytics, resetEphemeralCollectIds } from './track.js';
import type { TrackContext } from './track.js';

const CODE = 'K7M2QX';

function memory(initial: Record<string, string> = {}): PrefStorage {
  const data = { ...initial };
  return {
    getItem(key) {
      return data[key] ?? null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}

function defaults(overrides: Partial<AppearanceState> = {}): AppearanceState {
  return {
    theme: 'twit',
    seasonal: { snow: true, lights: true, decor: true },
    prefs: { motionOn: true, soundOn: false, volume: 0.5 },
    reducedMotion: false,
    ...overrides,
  };
}

function context(overrides: Partial<TrackContext> = {}): TrackContext & { sent: string[] } {
  const sent: string[] = [];
  const ctx: TrackContext & { sent: string[] } = {
    config: resolveAnalyticsConfig({
      measurementId: 'G-TESTMEASURE1',
      development: false,
      test: false,
    }),
    consent: 'accepted',
    now: 1_700_000_000_000,
    origin: 'https://play.example',
    referrer: '',
    pathname: '/',
    clientId: '1234567890.1700000000000',
    sessionId: '1700000000000',
    sequence: 1,
    send(url) {
      sent.push(url);
    },
    sent,
    ...overrides,
  };
  return ctx;
}

describe('analytics configuration', () => {
  it('stays off without ids and in development or tests', () => {
    expect(resolveAnalyticsConfig({ development: false, test: false }).enabled).toBe(false);
    expect(
      resolveAnalyticsConfig({
        measurementId: 'G-TESTMEASURE1',
        development: true,
        test: false,
      }).enabled,
    ).toBe(false);
    expect(
      resolveAnalyticsConfig({
        measurementId: 'G-TESTMEASURE1',
        development: false,
        test: true,
      }).enabled,
    ).toBe(false);
    expect(
      resolveAnalyticsConfig({
        measurementId: 'G-TESTMEASURE1',
        development: true,
        test: false,
        force: 'true',
      }).gaMeasurementId,
    ).toBe('G-TESTMEASURE1');
  });

  it('rejects an invalid measurement id or token', () => {
    const invalid = resolveAnalyticsConfig({
      measurementId: 'UA-123',
      cfToken: 'short',
      development: false,
      test: false,
    });
    expect(invalid.enabled).toBe(false);
    expect(invalid.gaMeasurementId).toBeNull();
    expect(invalid.cfToken).toBeNull();
    expect(invalid.invalidMeasurementId).toBe(true);
    expect(invalid.invalidCfToken).toBe(true);
  });
});

describe('analytics consent', () => {
  it('records accept, reject, and a later withdrawal', () => {
    const store = memory();
    expect(readConsent(store)).toBeNull();
    writeConsent(store, 'accepted');
    expect(readConsent(store)).toBe('accepted');
    writeConsent(store, 'rejected');
    expect(readConsent(store)).toBe('rejected');
    expect(readConsent(memory({ 'son-yorum:analytics-consent': 'maybe' }))).toBeNull();
  });

  it('sends nothing before consent and nothing after withdrawal', () => {
    resetCollectState();
    const pending = context({ consent: null });
    expect(emitAnalytics('page_view', { page_name: 'home' }, pending, 'page:1')).toBeNull();
    expect(pending.sent).toEqual([]);
    const rejected = context({ consent: 'rejected' });
    expect(emitAnalytics('page_view', { page_name: 'home' }, rejected, 'page:2')).toBeNull();
    expect(rejected.sent).toEqual([]);
  });

  it('names Google cookies that withdrawal clears', () => {
    expect(googleAnalyticsCookieNames('_ga=1; theme=midnight; _ga_TEST=2')).toEqual([
      '_ga',
      '_ga_TEST',
    ]);
  });
});

describe('analytics privacy', () => {
  it('uses fixed page names and drops private routes, admin, and dev tools', () => {
    expect(pageNameFromPath('/')).toBe('home');
    expect(pageNameFromPath('/create')).toBe('create_room');
    expect(pageNameFromPath('/join')).toBe('join_room');
    expect(pageNameFromPath('/solo')).toBe('solo_setup');
    expect(pageNameFromPath(`/room/${CODE}`)).toBe('lobby');
    expect(pageNameFromPath(`/room/${CODE}/play`)).toBe('play');
    expect(pageNameFromPath(`/room/${CODE}/results`)).toBe('results');
    expect(pageNameFromPath('/rules')).toBe('how_to_play');
    expect(pageNameFromPath('/contact')).toBe('contact');
    expect(pageNameFromPath('/admin')).toBeNull();
    expect(pageNameFromPath('/admin/rooms')).toBeNull();
    expect(pageNameFromPath('/dev/sounds')).toBeNull();
  });

  it('strips room codes, queries, and private referrers from the collect URL', () => {
    resetCollectState();
    const ctx = context({
      pathname: `/room/${CODE}/play`,
      referrer: `https://play.example/room/${CODE}?code=${CODE}#hand`,
      origin: `https://user:secret@play.example/room/${CODE}`,
    });
    const url = emitAnalytics(
      'page_view',
      {
        page_name: 'play',
        room: CODE,
        nickname: 'ada',
        token: 'reconnect-token',
        email: 'ada@example.com',
        message: 'gizli taslak',
      },
      ctx,
      'page:play',
    );
    expect(url).toContain('https://www.google-analytics.com/g/collect?');
    expect(url).toContain('ep.page_name=play');
    expect(url).toContain(encodeURIComponent('https://analytics.invalid/a/play'));
    expect(url).not.toContain(CODE);
    expect(url).not.toContain('ada');
    expect(url).not.toContain('reconnect');
    expect(url).not.toContain('example.com');
    expect(ctx.sent).toEqual([url]);
  });

  it('keeps a public referrer and drops its query string', () => {
    expect(sanitizeReferrer('https://play.example/join?code=K7M2QX')).toBe('');
    expect(sanitizeReferrer('https://play.example/rules')).toBe('https://play.example/rules');
    expect(pageLocation('https://play.example', 'lobby')).toBe('https://play.example/a/lobby');
  });

  it('drops parameters outside the allowlist', () => {
    expect(
      sanitizeEventParams('feedback_submitted', { message: 'merhaba', email: 'a@b.c' }),
    ).toEqual({});
    expect(sanitizeEventParams('room_created', { mode: 'multiplayer', code: CODE })).toEqual({
      mode: 'multiplayer',
    });
  });

  it('ignores a second event with the same key and a failed send', () => {
    resetCollectState();
    expect(claimSend('page:home', 10)).toBe(true);
    expect(claimSend('page:home', 10)).toBe(false);
    expect(claimSend('page:home', 2_000)).toBe(true);
    const ctx = context({ now: 5_000 });
    emitAnalytics('room_joined', { mode: 'multiplayer' }, ctx, 'joined:1');
    expect(emitAnalytics('room_joined', { mode: 'multiplayer' }, ctx, 'joined:1')).toBeNull();
    expect(ctx.sent).toHaveLength(1);
    expect(() => {
      deliverCollect('https://www.google-analytics.com/g/collect?v=2', () => {
        throw new Error('blocked');
      });
    }).not.toThrow();
  });

  it('does not send an admin page view', () => {
    resetCollectState();
    const ctx = context({ pathname: '/admin' });
    expect(emitAnalytics('page_view', { page_name: 'home' }, ctx, 'admin')).toBeNull();
    expect(ctx.sent).toEqual([]);
  });
});

describe('appearance preferences', () => {
  it('snapshots the current settings and reports later changes separately', () => {
    const initial = defaults();
    expect(appearanceSnapshot(initial)).toMatchObject({
      snapshot: 'yes',
      theme: 'twit',
      snow: 'on',
      lights: 'on',
      decor: 'on',
      sound: 'off',
      motion: 'on',
      reduced_motion: 'off',
      volume_range: 'medium',
      matches_defaults: 'yes',
      seasonal_independent: 'yes',
    });
    expect(
      appearanceSnapshot(defaults({ seasonal: { snow: false, lights: false, decor: false } }))
        .matches_defaults,
    ).toBe('no');
    expect(appearanceSnapshot(defaults({ theme: 'midnight' })).matches_defaults).toBe('no');
    expect(volumeRange(0)).toBe('muted');
    expect(volumeRange(0.4)).toBe('low');
    expect(volumeRange(0.9)).toBe('high');
    const themed = defaults({ theme: 'emerald' });
    expect(appearanceChanges(initial, themed)).toEqual([
      { event: 'theme_changed', params: { snapshot: 'no', theme: 'emerald' } },
    ]);
    const snowy = defaults({
      seasonal: { snow: true, lights: false, decor: true },
    });
    expect(appearanceSnapshot(snowy).seasonal_independent).toBe('yes');
    expect(appearanceSnapshot({ ...snowy, theme: 'christmas' }).seasonal_independent).toBe('no');
    expect(appearanceChanges(initial, snowy).map((change) => change.params.setting)).toEqual([
      'lights',
    ]);
    expect(
      appearanceChanges(initial, defaults({ prefs: { ...initial.prefs, volume: 0.6 } })),
    ).toEqual([]);
    expect(
      appearanceChanges(initial, defaults({ reducedMotion: true })).map((change) => change.params),
    ).toEqual([{ snapshot: 'no', setting: 'reduced_motion', value: 'on' }]);
  });
});

describe('Cloudflare isolation', () => {
  it('keeps the beacon off admin routes and out of the room path', () => {
    const token = 'cfTestToken012345';
    const html = cloudflareFrameHtml(token);
    expect(html).toContain('"spa":false');
    expect(html).toContain(token);
    expect(html).not.toContain('/room/');
    expect(cloudflareFrameHtml('bad token')).toBeNull();
    expect(cloudflareRouteAllowed('/admin')).toBe(false);
    expect(cloudflareRouteAllowed('/dev/sounds')).toBe(false);
    expect(cloudflareRouteAllowed(`/room/${CODE}/play`)).toBe(false);
    expect(cloudflareRouteAllowed('/join', `?code=${CODE}`)).toBe(false);
    expect(cloudflareRouteAllowed('/')).toBe(true);
    expect(cloudflareRouteAllowed('/rules')).toBe(true);
  });

  it('mounts one sandboxed frame and removes it', () => {
    const holder: { frame: FrameElement | null } = { frame: null };
    const doc: FrameDocument = {
      getElementById(id: string): FrameElement | null {
        const frame = holder.frame;
        if (frame === null || frame.id !== id) return null;
        return frame;
      },
      createElement(): FrameElement {
        const frame: FrameElement = {
          id: '',
          title: '',
          hidden: false,
          sandbox: '',
          referrerPolicy: '',
          srcdoc: '',
          setAttribute() {
            return undefined;
          },
          remove() {
            holder.frame = null;
          },
        };
        return frame;
      },
      body: {
        appendChild(node: FrameElement) {
          holder.frame = node;
        },
      },
    };
    expect(mountCloudflareFrame(doc, 'cfTestToken012345')).toBe(true);
    expect(holder.frame?.sandbox).toBe('allow-scripts');
    expect(holder.frame?.referrerPolicy).toBe('no-referrer');
    expect(holder.frame?.srcdoc).not.toContain(CODE);
    expect(mountCloudflareFrame(doc, 'cfTestToken012345')).toBe(false);
    removeCloudflareFrame(doc);
    expect(holder.frame).toBeNull();
    resetEphemeralCollectIds();
  });
});
