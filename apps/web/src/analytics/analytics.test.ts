import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../game/table/prefs.js';
import { appearanceChanges, appearanceSnapshot, volumeRange } from './appearance.js';
import type { AppearanceState } from './appearance.js';
import { resolveAnalyticsConfig } from './config.js';
import {
  cookieDomains,
  expireCookieStrings,
  googleAnalyticsCookieNames,
  readConsent,
  writeConsent,
} from './consent.js';
import { sanitizeEventParams } from './events.js';
import {
  disableFlag,
  GTAG_SCRIPT_ID,
  installGtag,
  regrantGtag,
  sendGtagEvent,
  withdrawGtag,
  type GtagDocument,
  type GtagWindow,
  type ScriptElement,
} from './gtag.js';
import { pageLocation, pageNameFromPath, pageReferrer, sanitizeReferrer } from './sanitize.js';
import { claimSend, emitAnalytics, resetTrackState } from './track.js';
import type { AnalyticsHit, TrackContext } from './track.js';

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

function context(overrides: Partial<TrackContext> = {}): TrackContext & { sent: AnalyticsHit[] } {
  const sent: AnalyticsHit[] = [];
  const ctx: TrackContext & { sent: AnalyticsHit[] } = {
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
    send(hit) {
      sent.push(hit);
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

  it('rejects an invalid measurement id and has no Cloudflare setting', () => {
    const invalid = resolveAnalyticsConfig({
      measurementId: 'UA-123',
      development: false,
      test: false,
    });
    expect(invalid.enabled).toBe(false);
    expect(invalid.gaMeasurementId).toBeNull();
    expect(invalid.invalidMeasurementId).toBe(true);
    expect(Object.keys(invalid).sort()).toEqual([
      'enabled',
      'gaMeasurementId',
      'invalidMeasurementId',
    ]);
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
    resetTrackState();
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

  it('expires Google cookies on the host and every parent domain', () => {
    expect(cookieDomains('localhost')).toEqual(['']);
    expect(cookieDomains('sonyorum.notdepressed.dev')).toEqual([
      '',
      'sonyorum.notdepressed.dev',
      'notdepressed.dev',
    ]);
    const strings = expireCookieStrings('_ga', 'sonyorum.notdepressed.dev');
    expect(strings).toHaveLength(3);
    for (const value of strings) expect(value).toMatch(/^_ga=; Max-Age=0; path=\//);
    expect(strings[2]).toContain('domain=notdepressed.dev');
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

  it('strips room codes, queries, and private referrers from the hit', () => {
    resetTrackState();
    const ctx = context({
      pathname: `/room/${CODE}/play`,
      referrer: `https://play.example/room/${CODE}?code=${CODE}#hand`,
      origin: `https://user:secret@play.example/room/${CODE}`,
    });
    const hit = emitAnalytics(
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
    expect(hit?.params).toEqual({ page_name: 'play' });
    expect(hit?.labels).toEqual({
      location: 'https://analytics.invalid/a/play',
      referrer: 'https://analytics.invalid/',
    });
    const serialized = JSON.stringify(hit);
    expect(serialized).not.toContain(CODE);
    expect(serialized).not.toContain('ada');
    expect(serialized).not.toContain('reconnect');
    expect(serialized).not.toContain('secret');
    expect(serialized).not.toContain('example.com');
    expect(ctx.sent).toEqual([hit]);
  });

  it('keeps a public referrer and drops its query string', () => {
    expect(sanitizeReferrer('https://play.example/join?code=K7M2QX')).toBe('');
    expect(sanitizeReferrer('https://play.example/rules')).toBe('https://play.example/rules');
    expect(pageLocation('https://play.example', 'lobby')).toBe('https://play.example/a/lobby');
    expect(pageReferrer('https://play.example', `https://play.example/room/${CODE}`)).toBe(
      'https://play.example/',
    );
    expect(pageReferrer('https://play.example', '')).toBe('https://play.example/');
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
    resetTrackState();
    expect(claimSend('page:home', 10)).toBe(true);
    expect(claimSend('page:home', 10)).toBe(false);
    expect(claimSend('page:home', 2_000)).toBe(true);
    const ctx = context({ now: 5_000 });
    emitAnalytics('room_joined', { mode: 'multiplayer' }, ctx, 'joined:1');
    expect(emitAnalytics('room_joined', { mode: 'multiplayer' }, ctx, 'joined:1')).toBeNull();
    expect(ctx.sent).toHaveLength(1);
    const failing = context({
      now: 9_000,
      send() {
        throw new Error('blocked');
      },
    });
    expect(() =>
      emitAnalytics('room_joined', { mode: 'single' }, failing, 'joined:2'),
    ).not.toThrow();
  });

  it('does not send an admin page view', () => {
    resetTrackState();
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

function fakeTag(): {
  win: GtagWindow;
  doc: GtagDocument;
  scripts: ScriptElement[];
  commands: () => unknown[][];
} {
  const scripts: ScriptElement[] = [];
  const win: GtagWindow = {};
  const doc: GtagDocument = {
    getElementById(id) {
      return scripts.find((script) => script.id === id) ?? null;
    },
    createElement() {
      return { id: '', async: false, src: '' };
    },
    head: {
      appendChild(node) {
        scripts.push(node);
      },
    },
  };
  return {
    win,
    doc,
    scripts,
    commands: () => (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>)),
  };
}

const LABELS = { location: 'https://play.example/a/play', referrer: 'https://play.example/' };

describe('official Google tag', () => {
  it('queues denied ad consent, fixed labels, and config before loading the script once', () => {
    const tag = fakeTag();
    expect(installGtag(tag.win, tag.doc, 'G-TESTMEASURE1', LABELS)).toBe(true);
    const commands = tag.commands();
    expect(commands.map((command) => command[0])).toEqual([
      'consent',
      'consent',
      'set',
      'js',
      'config',
    ]);
    expect(commands[0]).toEqual([
      'consent',
      'default',
      {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
    ]);
    expect(commands[1]).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
    expect(commands[2]?.[1]).toMatchObject({
      page_location: LABELS.location,
      page_referrer: LABELS.referrer,
      page_title: 'Son Yorum',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    expect(commands[4]).toEqual([
      'config',
      'G-TESTMEASURE1',
      { send_page_view: false, cookie_domain: 'none', cookie_flags: 'SameSite=Lax;Secure' },
    ]);
    expect(tag.scripts).toEqual([
      {
        id: GTAG_SCRIPT_ID,
        async: true,
        src: 'https://www.googletagmanager.com/gtag/js?id=G-TESTMEASURE1',
      },
    ]);
    expect(installGtag(tag.win, tag.doc, 'G-TESTMEASURE1', LABELS)).toBe(false);
    expect(tag.scripts).toHaveLength(1);
  });

  it('sends events with the label URL and stops on withdrawal', () => {
    const tag = fakeTag();
    installGtag(tag.win, tag.doc, 'G-TESTMEASURE1', LABELS);
    sendGtagEvent(tag.win, 'G-TESTMEASURE1', 'page_view', { page_name: 'play' }, LABELS);
    const event = tag.commands().at(-1);
    expect(event).toEqual([
      'event',
      'page_view',
      {
        page_name: 'play',
        page_location: LABELS.location,
        page_referrer: LABELS.referrer,
        page_title: 'Son Yorum',
        send_to: 'G-TESTMEASURE1',
      },
    ]);
    withdrawGtag(tag.win, 'G-TESTMEASURE1');
    expect(tag.commands().at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
    expect(tag.win[disableFlag('G-TESTMEASURE1')]).toBe(true);
    regrantGtag(tag.win, 'G-TESTMEASURE1');
    expect(tag.win[disableFlag('G-TESTMEASURE1')]).toBe(false);
  });
});
