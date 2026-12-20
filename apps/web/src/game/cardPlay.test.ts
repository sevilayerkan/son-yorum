import { describe, expect, it } from 'vitest';
import { interpretCardClick, type CardClick } from './cardPlay.js';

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
