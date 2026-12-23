import { readFileSync } from 'node:fs';
import type { AllowedAction, GameEvent, PublicVote, VoteResult } from '@son-yorum/engine';
import type { Ack } from '@son-yorum/shared';
import { describe, expect, it } from 'vitest';
import { describeEvent, errorText } from './labels';
import {
  emitWithStaleRetry,
  evaluationCopy,
  evaluationModeLabel,
  evaluationPickKey,
  type CommandEnvelope,
  lastVoteLines,
  selectableIds,
  shouldRetryStale,
  VOTE_STALE_RETRIES,
  voteTotals,
} from './voting';

const voting: PublicVote = { stage: 'voting', votedCount: 2, tiedIds: [] };
const tie: PublicVote = { stage: 'tieBreak', votedCount: 0, tiedIds: ['c1', 'c3'] };
const result: VoteResult = {
  round: 3,
  closedBy: 'timeout',
  tally: [
    { instanceId: 'c1', ownerId: 'ada', votes: 2 },
    { instanceId: 'c2', ownerId: 'bora', votes: 0 },
    { instanceId: 'c3', ownerId: 'bora', votes: 2 },
  ],
};
const actions = (...items: AllowedAction[]): ReadonlySet<AllowedAction> => new Set(items);
const names: Record<string, string> = { ada: 'Ada', bora: 'Bora' };
const nameOf = (id: string): string => names[id] ?? id;

describe('vote retries', () => {
  it('retries only a stale vote, a bounded number of times', () => {
    const stale = { ok: false as const, errorCode: 'STALE_VERSION' as const, version: 9 };
    expect(shouldRetryStale('game:castVote', stale, 0)).toBe(true);
    expect(shouldRetryStale('game:castVote', stale, VOTE_STALE_RETRIES - 1)).toBe(true);
    expect(shouldRetryStale('game:castVote', stale, VOTE_STALE_RETRIES)).toBe(false);
    expect(shouldRetryStale('game:chooseWinner', stale, 0)).toBe(false);
    expect(shouldRetryStale('game:draw', stale, 0)).toBe(false);
    expect(shouldRetryStale('game:castVote', { ok: false, errorCode: 'ALREADY_VOTED' }, 0)).toBe(
      false,
    );
    expect(shouldRetryStale('game:castVote', { ok: true, version: 4 }, 0)).toBe(false);
  });

  it('uses the shared helper for every command', () => {
    const source = readSource('./GameContext.tsx');
    expect(source).toContain('emitWithStaleRetry(');
    expect(source).not.toContain('for (let attempt');
  });
});

type VersionAck = Ack<{ version: number }>;

/** A fake socket that answers with the given acks in order and records every envelope. */
function fakeEmit(acks: VersionAck[]) {
  const sent: CommandEnvelope[] = [];
  const emit = (envelope: CommandEnvelope): Promise<VersionAck> => {
    sent.push(envelope);
    const ack = acks[sent.length - 1];
    if (ack === undefined) throw new Error('unexpected extra send');
    return Promise.resolve(ack);
  };
  return { sent, emit };
}

const stale = (version?: number): VersionAck =>
  version === undefined
    ? { ok: false, errorCode: 'STALE_VERSION' }
    : { ok: false, errorCode: 'STALE_VERSION', version };
const payload = { commentInstanceId: 'c1' };

describe('vote retry loop', () => {
  it('resends a stale vote with the same commandId on the updated version until it succeeds', async () => {
    const socket = fakeEmit([stale(8), stale(9), { ok: true, version: 10 }]);
    const ack = await emitWithStaleRetry('game:castVote', payload, 'cmd-1', () => 7, socket.emit);
    expect(ack).toEqual({ ok: true, version: 10 });
    expect(socket.sent).toEqual([
      { commandId: 'cmd-1', expectedVersion: 7, payload },
      { commandId: 'cmd-1', expectedVersion: 8, payload },
      { commandId: 'cmd-1', expectedVersion: 9, payload },
    ]);
  });

  it('falls back to the latest known version when a stale ack carries none', async () => {
    let known = 3;
    const socket = fakeEmit([stale(), { ok: true, version: 6 }]);
    const ack = await emitWithStaleRetry(
      'game:castVote',
      payload,
      'cmd-2',
      () => {
        known += 2;
        return known;
      },
      socket.emit,
    );
    expect(ack.ok).toBe(true);
    expect(socket.sent.map((envelope) => envelope.expectedVersion)).toEqual([5, 7]);
  });

  it('stops after the retry limit and returns the last stale rejection', async () => {
    const socket = fakeEmit([stale(2), stale(3), stale(4), stale(5)]);
    const ack = await emitWithStaleRetry('game:castVote', payload, 'cmd-3', () => 1, socket.emit);
    expect(ack).toEqual(stale(5));
    expect(socket.sent).toHaveLength(VOTE_STALE_RETRIES + 1);
    expect(new Set(socket.sent.map((envelope) => envelope.commandId))).toEqual(new Set(['cmd-3']));
  });

  it('returns a non-retryable rejection at once, also after a stale one', async () => {
    const closed = fakeEmit([{ ok: false, errorCode: 'VOTING_CLOSED', version: 4 }]);
    expect(
      await emitWithStaleRetry('game:castVote', payload, 'cmd-4', () => 4, closed.emit),
    ).toEqual({ ok: false, errorCode: 'VOTING_CLOSED', version: 4 });
    expect(closed.sent).toHaveLength(1);

    const voted = fakeEmit([stale(5), { ok: false, errorCode: 'ALREADY_VOTED', version: 6 }]);
    const ack = await emitWithStaleRetry('game:castVote', payload, 'cmd-5', () => 4, voted.emit);
    expect(ack).toEqual({ ok: false, errorCode: 'ALREADY_VOTED', version: 6 });
    expect(voted.sent).toHaveLength(2);
  });

  it('never resends any other command', async () => {
    const socket = fakeEmit([stale(9)]);
    const ack = await emitWithStaleRetry(
      'game:chooseWinner',
      payload,
      'cmd-6',
      () => 8,
      socket.emit,
    );
    expect(ack).toEqual(stale(9));
    expect(socket.sent).toHaveLength(1);
  });
});

describe('evaluation pick key', () => {
  it('changes when voting turns into a tie-break or a host pick, and on every round', () => {
    const keys = [
      evaluationPickKey(4, voting),
      evaluationPickKey(4, tie),
      evaluationPickKey(4, { ...tie, stage: 'hostPick', tiedIds: [] }),
      evaluationPickKey(5, voting),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    expect(evaluationPickKey(4, { ...voting, votedCount: 3 })).toBe(keys[0]);
    expect(evaluationPickKey(4, null)).toBe('4:host');
  });

  it('keys the table pick and the pending vote to the current decision', () => {
    const page = readSource('../pages/PlayPage.tsx');
    expect(page).toContain('winnerPick?.key === pickKey');
    expect(page).toContain('casting && votePending === pickKey');
    expect(page).toContain('disabled={winnerChoice === null || sendingVote}');
    expect(page).toContain('if (!ok) setVotePending(');
  });
});

describe('evaluation copy', () => {
  it('describes each stage for voters and the host', () => {
    const single = { vote: null, singleComment: true };
    expect(evaluationCopy(single, actions('chooseWinner'), null)).toContain('Kendiliğinden');
    const host = { vote: null, singleComment: false };
    expect(evaluationCopy(host, actions('chooseWinner'), null)).toBe(
      'Yorumlar açıldı. Kazanan yorumu seç.',
    );
    expect(evaluationCopy(host, actions(), null)).toContain('Oda sahibinin');
    const open = { vote: voting, singleComment: false };
    expect(evaluationCopy(open, actions('castVote'), null)).toContain('Oy veren: 2');
    expect(evaluationCopy(open, actions(), 'c1')).toContain('Oyun alındı');
    expect(evaluationCopy(open, actions(), null)).toBe('Oylama sürüyor. Oy veren: 2.');
    const tied = { vote: tie, singleComment: false };
    expect(evaluationCopy(tied, actions('chooseWinner'), null)).toContain('Eşit oy alan');
    expect(evaluationCopy(tied, actions(), null)).toContain('Oda sahibi');
    const none = {
      vote: { ...tie, stage: 'hostPick' as const, tiedIds: [] },
      singleComment: false,
    };
    expect(evaluationCopy(none, actions('chooseWinner'), null)).toContain('sen seç');
  });

  it('never shows totals while voting and limits a tie-break to the tied comments', () => {
    expect(voteTotals(voting, result)).toBeNull();
    expect(voteTotals(null, null)).toBeNull();
    expect(voteTotals(tie, result)?.get('c3')).toBe(2);
    expect(selectableIds(voting)).toBeNull();
    expect([...(selectableIds(tie) ?? [])]).toEqual(['c1', 'c3']);
  });

  it('lists the latest totals per comment and numbers Flood comments', () => {
    expect(lastVoteLines(result, nameOf)).toEqual([
      'Ada: 2 oy',
      'Bora · Yorum 1: 0 oy',
      'Bora · Yorum 2: 2 oy',
    ]);
    expect(evaluationModeLabel('host')).toBe('Oda sahibi seçer');
    expect(evaluationModeLabel('vote')).toBe('Oylama');
  });
});

describe('voting labels', () => {
  it('writes every voting event in Turkish without a voter choice', () => {
    const events: GameEvent[] = [
      { type: 'votingOpened', round: 2 },
      { type: 'voteCast', votedCount: 3 },
      { type: 'votingClosed', result },
      { type: 'voteTied', tiedIds: ['c1', 'c3'] },
      { type: 'winnerChosen', winnerId: 'ada', via: 'vote' },
      { type: 'winnerChosen', winnerId: 'ada', via: 'auto' },
      { type: 'winnerChosen', winnerId: 'ada' },
    ];
    const lines = events.map((event) => describeEvent(event, nameOf));
    expect(lines).toEqual([
      'Oylama açıldı.',
      'Oy veren: 3.',
      'Oylama süresi doldu. Verilen oylar sayıldı.',
      'Oylar eşit. Oda sahibi seçecek.',
      'Oylamayı Ada kazandı.',
      'Tek yorum kendiliğinden kazandı: Ada.',
      'Kazanan: Ada.',
    ]);
    expect(lines.join(' ')).not.toContain('c1');
  });

  it('translates every voting error', () => {
    for (const code of [
      'NOT_VOTING',
      'VOTING_OPEN',
      'VOTING_CLOSED',
      'VOTING_PAUSED',
      'NOT_A_VOTER',
      'ALREADY_VOTED',
      'NOT_TIED',
      'NOT_ENOUGH_VOTERS',
    ]) {
      expect(errorText(code)).not.toBe('İşlem yapılamadı.');
    }
  });
});

function readSource(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}
