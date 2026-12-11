import type { GameEvent, GameState } from '@son-yorum/engine';
import { describe, expect, it } from 'vitest';
import type { RoomSnapshot } from '../rooms/types.js';
import { projectCommit, seatedHumanCount } from './project.js';

const SECRET = 'bu gizli klavye metni saklanamaz';

function room(partial: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'SECRETCODE',
    version: 1,
    ownerId: 'h1',
    mode: 'multiplayer',
    settings: { timers: { normalTurnMs: 30_000, reactionMs: null, evaluationMs: null } },
    members: [
      {
        id: 'h1',
        nickname: 'GizliNick',
        joinOrder: 0,
        role: 'player',
        tokenHash: 'token-hash-secret',
      },
    ],
    nextJoinOrder: 1,
    game: null,
    createdAt: 0,
    ...partial,
  };
}

function state(partial: Partial<GameState>): GameState {
  return {
    phase: 'TURN',
    round: 1,
    seatOrder: ['h1'],
    hands: {},
    cards: {},
    submissions: {},
    pendingAttack: null,
    drawPile: [],
    discardPile: [],
    lastRoundResult: null,
    ...partial,
  } as GameState;
}

describe('analytics projection', () => {
  it('counts seated humans and ignores bots, pending members, and reconnects', () => {
    const before = room();
    const after = room({
      members: [
        ...before.members,
        {
          id: 'pending',
          nickname: 'Bekleyen',
          joinOrder: 1,
          role: 'pending',
          tokenHash: 'pending-hash',
        },
        {
          id: 'bot',
          nickname: 'Bot',
          joinOrder: 2,
          role: 'player',
          tokenHash: 'bot-hash',
          bot: { difficulty: 'normal', speed: 'normal' },
        },
      ],
    });
    expect(seatedHumanCount(after)).toBe(1);
    expect(projectCommit(before, after, []).seatedHumans).toBe(1);
    expect(projectCommit(after, after, []).seatedHumans).toBe(1);
  });

  it('attributes a Retweet to the copied effect and counts the tweet replacement', () => {
    const before = room();
    const after = room({
      game: state({ seatOrder: ['h1'], hands: { h1: [] } }),
    });
    const events: GameEvent[] = [
      { type: 'gameStarted', playerIds: ['h1'] },
      {
        type: 'specialPlayed',
        playerId: 'h1',
        effectId: 'trend',
        viaRetweet: true,
        targetId: null,
      },
      { type: 'tweetChanged', tweetContentId: 'tweet_009' },
    ];
    const projection = projectCommit(before, after, events);
    expect(projection.delta?.replacements).toBe(1);
    expect(projection.delta?.presentations).toEqual([{ contentId: 'tweet_009', count: 1 }]);
    expect(projection.delta?.specials).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ effectId: 'retweet', rawPlays: 1, effectivePlays: 0 }),
        expect.objectContaining({ effectId: 'trend', rawPlays: 0, effectivePlays: 1 }),
      ]),
    );
  });

  it('records the chosen Flood comment and not the other card or the winner id alone', () => {
    const playing = state({
      seatOrder: ['h1'],
      submissions: {
        h1: {
          commentIds: ['a', 'b'],
          keyboardText: null,
          supportIds: ['flood-card'],
          flood: true,
          pinned: false,
        },
      },
      cards: {
        a: { instanceId: 'a', contentId: 'comment_001', kind: 'comment' },
        b: { instanceId: 'b', contentId: 'comment_002', kind: 'comment' },
        'flood-card': {
          instanceId: 'flood-card',
          contentId: 'flood',
          kind: 'special',
          effectId: 'flood',
        },
      },
    });
    const before = room({ game: playing });
    const revealed = projectCommit(before, before, [{ type: 'commentsRevealed', entries: [] }]);
    expect(revealed.delta).toMatchObject({
      evaluatedHuman: 1,
      catalogHuman: 2,
      floodHuman: 1,
    });
    const chosen = room({
      game: state({
        ...playing,
        submissions: {},
        lastRoundResult: { winnerId: 'h1', commentInstanceId: 'b' },
      }),
    });
    const win = projectCommit(before, chosen, [{ type: 'winnerChosen', winnerId: 'h1' }]);
    expect(win.delta?.wins).toEqual([
      { contentId: 'comment_002', custom: false, flood: true, actorKind: 'human' },
    ]);
    const missing = projectCommit(before, room({ game: state({ submissions: {} }) }), [
      { type: 'winnerChosen', winnerId: 'h1' },
    ]);
    expect(missing.delta?.wins).toEqual([]);
  });

  it('counts a custom comment without keeping the text', () => {
    const before = room({
      game: state({
        submissions: {},
        cards: {
          k: { instanceId: 'k', contentId: 'keyboard', kind: 'special', effectId: 'keyboard' },
        },
        hands: { h1: ['k'] },
      }),
    });
    const after = room({
      game: state({
        cards: before.game?.cards ?? {},
        hands: { h1: [] },
        submissions: {
          h1: {
            commentIds: [],
            keyboardText: SECRET,
            supportIds: ['k'],
            flood: false,
            pinned: false,
          },
        },
      }),
    });
    const locked = projectCommit(before, after, [{ type: 'commentLocked', playerId: 'h1' }]);
    expect(locked.delta?.keyboardHuman).toBe(1);
    expect(locked.delta?.specials).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ effectId: 'keyboard', rawPlays: 1, effectivePlays: 1 }),
      ]),
    );
    expect(JSON.stringify(locked)).not.toContain(SECRET);
    expect(JSON.stringify(locked)).not.toContain('GizliNick');
    expect(JSON.stringify(locked)).not.toContain('SECRETCODE');
    expect(JSON.stringify(locked)).not.toContain('token-hash-secret');

    const revealed = room({
      game: state({
        cards: before.game?.cards ?? {},
        submissions: {},
        lastRoundResult: { winnerId: 'h1', commentInstanceId: 'k' },
      }),
    });
    const win = projectCommit(after, revealed, [{ type: 'winnerChosen', winnerId: 'h1' }]);
    expect(win.delta?.wins).toEqual([
      { contentId: null, custom: true, flood: false, actorKind: 'human' },
    ]);
    expect(JSON.stringify(win)).not.toContain(SECRET);
  });

  it('separates Son Yorum calls, misses, and penalties for humans and bots', () => {
    const before = room({
      members: [
        {
          id: 'h1',
          nickname: 'GizliNick',
          joinOrder: 0,
          role: 'player',
          tokenHash: 'token-hash-secret',
        },
        {
          id: 'bot',
          nickname: 'Bot',
          joinOrder: 1,
          role: 'player',
          tokenHash: 'bot-hash',
          bot: { difficulty: 'hard', speed: 'fast' },
        },
      ],
      game: state({ seatOrder: ['h1', 'bot'] }),
    });
    const events: GameEvent[] = [
      { type: 'sonYorumOpened', playerId: 'h1' },
      { type: 'autoActed', playerId: 'h1', kind: 'sonYorum' },
      { type: 'lastReported', reporterId: 'bot', targetId: 'h1', correct: true },
      { type: 'sonYorumOpened', playerId: 'bot' },
      { type: 'lastCalled', playerId: 'bot' },
    ];
    expect(projectCommit(before, before, events).delta).toMatchObject({
      sonOpportunitiesHuman: 1,
      sonMissedHuman: 1,
      sonPenaltiesHuman: 1,
      sonCallsHuman: 0,
      sonOpportunitiesBot: 1,
      sonCallsBot: 1,
      sonMissedBot: 0,
    });
  });

  it('counts a drawn special and not a card that only changed hands', () => {
    const before = room({
      game: state({
        seatOrder: ['h1', 'h2'],
        hands: { h1: ['kept'], h2: [] },
        drawPile: ['drawn'],
        cards: {
          kept: { instanceId: 'kept', contentId: 'shield', kind: 'special', effectId: 'shield' },
          drawn: { instanceId: 'drawn', contentId: 'edit', kind: 'special', effectId: 'edit' },
        },
      }),
    });
    const after = room({
      members: [
        ...before.members,
        { id: 'h2', nickname: 'Iki', joinOrder: 1, role: 'player', tokenHash: 'h2-hash' },
      ],
      game: state({
        seatOrder: ['h1', 'h2'],
        hands: { h1: [], h2: ['kept', 'drawn'] },
        drawPile: [],
        cards: before.game?.cards ?? {},
      }),
    });
    const projection = projectCommit(before, after, [
      { type: 'cardsDrawn', playerId: 'h2', count: 1, reason: 'voluntary' },
      { type: 'handsSwapped', playerId: 'h1', targetId: 'h2' },
    ]);
    expect(projection.delta?.drawn).toEqual([
      expect.objectContaining({ effectId: 'edit', actorKind: 'human', drawn: 1 }),
    ]);
  });
});
