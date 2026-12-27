import { describe, expect, it } from 'vitest';
import { interpretCardClick, keptRedirectId, type CardClick } from './cardPlay.js';

function click(overrides: Partial<CardClick> = {}): CardClick {
  return {
    kind: 'comment',
    playable: false,
    resolvedEffect: null,
    selecting: false,
    multiComment: false,
    keyboardOn: false,
    exchangeOn: false,
    pinDiscard: false,
    reselectComment: false,
    respondAttack: false,
    ...overrides,
  };
}

describe('interpretCardClick', () => {
  it('answers an attack with Mavi tik as a reaction', () => {
    expect(
      interpretCardClick(
        click({ kind: 'special', effectId: 'verified', respondAttack: true, playable: true }),
      ),
    ).toEqual({ kind: 'verify' });
  });

  it('plays a comment as soon as it is tapped during selection', () => {
    expect(interpretCardClick(click({ selecting: true }))).toEqual({ kind: 'play-comment' });
  });

  it('does not submit one comment while Flood still needs a second card', () => {
    expect(interpretCardClick(click({ selecting: true, multiComment: true }))).toEqual({
      kind: 'toggle-comment',
    });
  });

  it('does not treat a comment tap as a play while Keyboard is the entry', () => {
    expect(interpretCardClick(click({ selecting: true, keyboardOn: true }))).toEqual({
      kind: 'ignore',
      because: 'keyboard-on',
    });
  });

  it('plays a special that needs no target immediately', () => {
    expect(
      interpretCardClick(
        click({ kind: 'special', effectId: 'trend', playable: true, resolvedEffect: 'trend' }),
      ),
    ).toEqual({ kind: 'play-special', needsChooser: false });
  });

  it('asks for a target before an attack leaves the hand', () => {
    expect(
      interpretCardClick(
        click({
          kind: 'special',
          effectId: 'attack_two',
          playable: true,
          resolvedEffect: 'attack_two',
        }),
      ),
    ).toEqual({ kind: 'play-special', needsChooser: true });
  });

  it('explains a comment tap while specials are being played', () => {
    expect(interpretCardClick(click())).toEqual({ kind: 'ignore', because: 'comment-not-now' });
  });

  it('explains a special that cannot be played yet', () => {
    expect(interpretCardClick(click({ kind: 'special', effectId: 'retweet' }))).toEqual({
      kind: 'ignore',
      because: 'special-not-now',
    });
  });
});

describe('keptRedirectId', () => {
  const hand = new Set(['c1', 'c2']);

  it('keeps the picker while the attack can still be answered', () => {
    expect(keptRedirectId('c1', hand, ['respondAttack'])).toBe('c1');
  });

  it('closes the picker once the attack no longer waits for this player', () => {
    expect(keptRedirectId('c1', hand, ['playComment', 'drawCard'])).toBeNull();
  });

  it('closes the picker when the card left the hand', () => {
    expect(keptRedirectId('c9', hand, ['respondAttack'])).toBeNull();
    expect(keptRedirectId(null, hand, ['respondAttack'])).toBeNull();
  });
});
