import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_CUES, type SoundCue } from './audioPolicy';
import { feelDealPlan, feelScenarios, type FeelScenario } from './feelFixtures';
import { type VisualKind } from './motion';

const REQUIRED = [
  'deal',
  'draw-one',
  'draw-many',
  'comment',
  'reveal',
  'special',
  'linc',
  'viral',
  'stack',
  'shield',
  'penalty',
  'exchange',
  'transfer',
  'tweet',
  'direction',
  'last-call',
  'report',
  'winner',
  'placement',
  'match',
] as const;

const KINDS: readonly VisualKind[] = [
  'deal',
  'draw',
  'play',
  'reveal',
  'attack',
  'defense',
  'exchange',
  'transfer',
  'status',
  'tweet',
  'direction',
  'last-call',
  'report',
  'winner',
  'placement',
  'match',
  'discard',
];

function sounds(scenarios: readonly FeelScenario[]): SoundCue[] {
  return scenarios.flatMap((scenario) =>
    scenario.events.flatMap((event) => (event.sound === null ? [] : [event.sound])),
  );
}

describe('game feel fixtures', () => {
  const scenarios = feelScenarios();

  it('covers the preview list with production events', () => {
    const ids = scenarios.map((scenario) => scenario.id);
    for (const id of REQUIRED) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const scenario of scenarios) {
      expect(scenario.title.length).toBeGreaterThan(0);
      if (scenario.id === 'comment') expect(scenario.events).toEqual([]);
      else expect(scenario.events.length).toBeGreaterThan(0);
    }
  });

  it('reaches every visual kind and every sound cue through the planner', () => {
    const kinds = new Set(
      scenarios.flatMap((scenario) => scenario.events.map((event) => event.kind)),
    );
    for (const kind of KINDS) expect(kinds.has(kind)).toBe(true);
    expect([...new Set(sounds(scenarios))].sort()).toEqual([...SOUND_CUES].sort());
    const penalty = scenarios.find((scenario) => scenario.id === 'penalty');
    expect(penalty?.events.some((event) => event.label.startsWith('Saldırı cezası'))).toBe(true);
    const stack = scenarios.find((scenario) => scenario.id === 'stack');
    expect(stack?.events.filter((event) => event.kind === 'attack')).toHaveLength(2);
  });

  it('deals three players with the production plan', () => {
    const plan = feelDealPlan();
    expect(plan.representative).toBe(false);
    expect(plan.cards).toHaveLength(18);
    expect(plan.cards.filter((card) => card.local)).toHaveLength(6);
  });

  it('keeps the lab on production components and out of production', () => {
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    const page = readFileSync(new URL('../../pages/dev/GameFeelPage.tsx', import.meta.url), 'utf8');
    const nav = readFileSync(new URL('../../site/SiteLayout.tsx', import.meta.url), 'utf8');
    expect(app).toContain('import.meta.env.DEV');
    expect(app).toContain('path="/dev/game-feel"');
    expect(app).toContain("import('./pages/dev/GameFeelPage')");
    expect(app).not.toMatch(/from ['"]\.\/pages\/dev\/GameFeelPage['"]/);
    expect(nav).not.toContain('/dev/game-feel');
    const bench = readFileSync(new URL('../../pages/dev/soundBench.tsx', import.meta.url), 'utf8');
    for (const name of [
      'DealLayer',
      'DrawFlightOverlay',
      'RevealBoard',
      'PlayerRail',
      'TweetPost',
      'Piles',
      'PlayingCard',
      'soundsToPlay',
      'feelScenarios',
      'useSoundBench',
    ]) {
      expect(page).toContain(name);
    }
    expect(page).not.toContain('createOscillator');
    expect(page).not.toContain('new AudioContext');
    expect(page).not.toContain('socket.io');
    expect(bench).toContain('playCue(');
  });
});
