import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ID = 'G-TESTMEASURE1';
const CODE = 'K7M2QX';

interface FakeBrowser {
  win: Record<string, unknown> & {
    dataLayer?: unknown[];
    location: { origin: string; pathname: string; hostname: string; reload: () => void };
  };
  scripts: { id: string; async: boolean; src: string }[];
  cookieWrites: string[];
  store: Record<string, string>;
  reload: ReturnType<typeof vi.fn>;
  commands: () => unknown[][];
  events: () => unknown[][];
}

function install(pathname: string, store: Record<string, string> = {}): FakeBrowser {
  const scripts: FakeBrowser['scripts'] = [];
  const cookieWrites: string[] = [];
  const reload = vi.fn();
  const win: FakeBrowser['win'] = {
    location: { origin: 'https://play.example', pathname, hostname: 'play.example', reload },
    localStorage: {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
    },
    matchMedia: () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => true,
  };
  const doc = {
    referrer: `https://play.example/join?code=${CODE}`,
    get cookie() {
      return '_ga=GA1.1.1; theme=x; _ga_TESTMEASURE1=GS1.1';
    },
    set cookie(value: string) {
      cookieWrites.push(value);
    },
    getElementById: (id: string) => scripts.find((script) => script.id === id) ?? null,
    createElement: () => ({ id: '', async: false, src: '' }),
    head: {
      appendChild: (node: FakeBrowser['scripts'][number]) => {
        scripts.push(node);
      },
    },
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  const commands = (): unknown[][] =>
    (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
  return {
    win,
    scripts,
    cookieWrites,
    store,
    reload,
    commands,
    events: () => commands().filter((command) => command[0] === 'event'),
  };
}

async function loadBrowser(): Promise<typeof import('./browser')> {
  vi.resetModules();
  return import('./browser');
}

function enableAnalytics(): void {
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', ID);
  vi.stubEnv('VITE_ANALYTICS_FORCE', 'true');
}

const ACCEPTED = { 'son-yorum:analytics-consent': 'accepted' };

describe('browser measurement flow', () => {
  // The first transform of browser.ts and its imports is slow under a full parallel run. Warming it
  // here keeps each test inside its own fake window.
  beforeAll(async () => {
    await import('./browser');
  }, 60_000);

  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('stays off by default even after consent', async () => {
    const fake = install('/');
    const browser = await loadBrowser();
    browser.chooseAnalyticsConsent('accepted');
    browser.activateMeasurement('/');
    browser.trackBrowserPage('/', 'k1');
    expect(fake.scripts).toEqual([]);
    expect(fake.win.dataLayer).toBeUndefined();
  });

  it('loads nothing before consent', async () => {
    enableAnalytics();
    const fake = install('/');
    const browser = await loadBrowser();
    browser.activateMeasurement('/');
    browser.trackBrowserPage('/', 'k1');
    browser.snapshotAppearanceOnce();
    expect(fake.scripts).toEqual([]);
    expect(fake.win.dataLayer).toBeUndefined();
    expect(fake.cookieWrites).toEqual([]);
  });

  it('loads the tag once on consent and snapshots appearance', async () => {
    enableAnalytics();
    const fake = install('/');
    const browser = await loadBrowser();
    browser.chooseAnalyticsConsent('accepted');
    browser.activateMeasurement('/');
    browser.trackBrowserPage('/', 'k1');
    expect(fake.scripts).toHaveLength(1);
    expect(fake.scripts[0]?.src).toBe(`https://www.googletagmanager.com/gtag/js?id=${ID}`);
    expect(fake.events().map((event) => event[1])).toEqual(['appearance_preferences', 'page_view']);
  });

  it('never puts the room path, code, or join referrer into any queued command', async () => {
    enableAnalytics();
    const fake = install(`/room/${CODE}/play`, { ...ACCEPTED });
    const browser = await loadBrowser();
    browser.activateMeasurement(`/room/${CODE}/play`);
    browser.trackBrowserPage(`/room/${CODE}/play`, 'k1');
    browser.trackBrowserAction('game_started', { mode: 'multiplayer', code: CODE }, `s:${CODE}`);
    const serialized = JSON.stringify(fake.commands());
    expect(serialized).not.toContain(CODE);
    expect(serialized).not.toContain('/room/');
    expect(serialized).not.toContain('code=');
    expect(serialized).toContain('https://play.example/a/play');
    const pageView = fake.events().find((event) => event[1] === 'page_view');
    expect(pageView?.[2]).toMatchObject({
      page_name: 'play',
      page_location: 'https://play.example/a/play',
      page_referrer: 'https://play.example/',
    });
  });

  it('sends one appearance snapshot per page load, then only changes', async () => {
    enableAnalytics();
    const fake = install('/', { ...ACCEPTED });
    const browser = await loadBrowser();
    browser.activateMeasurement('/');
    browser.snapshotAppearanceOnce();
    browser.snapshotAppearanceOnce();
    fake.store['son-yorum:theme'] = 'emerald';
    browser.syncAppearance(false);
    expect(fake.events().map((event) => event[1])).toEqual([
      'appearance_preferences',
      'theme_changed',
    ]);
    const nextLoad = install('/', { ...ACCEPTED });
    const reloaded = await loadBrowser();
    reloaded.activateMeasurement('/');
    reloaded.snapshotAppearanceOnce();
    expect(nextLoad.events().map((event) => event[1])).toEqual(['appearance_preferences']);
  });

  it('pauses on admin and dev routes and resumes on public ones', async () => {
    enableAnalytics();
    const fake = install('/', { ...ACCEPTED });
    const browser = await loadBrowser();
    browser.activateMeasurement('/');
    browser.pauseMeasurement();
    expect(fake.win[`ga-disable-${ID}`]).toBe(true);
    browser.activateMeasurement('/admin');
    browser.trackBrowserPage('/admin', 'k2');
    browser.activateMeasurement('/dev/sounds');
    browser.trackBrowserPage('/dev/sounds', 'k3');
    expect(fake.win[`ga-disable-${ID}`]).toBe(true);
    expect(fake.events()).toEqual([]);
    browser.activateMeasurement('/rules');
    expect(fake.win[`ga-disable-${ID}`]).toBe(false);
  });

  it('withdraws consent, clears cookies on every domain, and reloads once', async () => {
    enableAnalytics();
    const fake = install('/', { ...ACCEPTED });
    const browser = await loadBrowser();
    browser.activateMeasurement('/');
    browser.chooseAnalyticsConsent('rejected');
    expect(fake.commands().at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
    expect(fake.win[`ga-disable-${ID}`]).toBe(true);
    expect(fake.cookieWrites).toEqual([
      '_ga=; Max-Age=0; path=/; SameSite=Lax',
      '_ga=; Max-Age=0; path=/; domain=play.example; SameSite=Lax',
      '_ga_TESTMEASURE1=; Max-Age=0; path=/; SameSite=Lax',
      '_ga_TESTMEASURE1=; Max-Age=0; path=/; domain=play.example; SameSite=Lax',
    ]);
    expect(fake.reload).toHaveBeenCalledTimes(1);
    const before = fake.events().length;
    browser.trackBrowserAction('room_joined', { mode: 'single' }, 'after');
    browser.activateMeasurement('/');
    expect(fake.events()).toHaveLength(before);
    expect(fake.win[`ga-disable-${ID}`]).toBe(true);
  });

  it('delays the withdrawal reload until the player leaves the room', async () => {
    enableAnalytics();
    const fake = install(`/room/${CODE}/play`, { ...ACCEPTED });
    const browser = await loadBrowser();
    browser.activateMeasurement(`/room/${CODE}/play`);
    browser.chooseAnalyticsConsent('rejected');
    expect(fake.reload).not.toHaveBeenCalled();
    browser.reloadIfPending(`/room/${CODE}/results`);
    expect(fake.reload).not.toHaveBeenCalled();
    browser.reloadIfPending('/');
    browser.reloadIfPending('/rules');
    expect(fake.reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload a withdrawal when the tag never loaded', async () => {
    enableAnalytics();
    const fake = install('/');
    const browser = await loadBrowser();
    browser.chooseAnalyticsConsent('rejected');
    expect(fake.reload).not.toHaveBeenCalled();
    expect(fake.scripts).toEqual([]);
  });
});
