import type { AllowedAction, EvaluationMode, PublicVote, VoteResult } from '@son-yorum/engine';
import type { Ack, MutationEvent } from '@son-yorum/shared';
import { t } from '../i18n';

/** Retries after STALE_VERSION per vote, with the same commandId. */
export const VOTE_STALE_RETRIES = 3;

/** Only a vote is retried automatically: it is immutable, so a retry cannot change a choice. */
export function shouldRetryStale(
  event: MutationEvent,
  ack: Ack<{ version: number }>,
  attempt: number,
): boolean {
  return (
    event === 'game:castVote' &&
    !ack.ok &&
    ack.errorCode === 'STALE_VERSION' &&
    attempt < VOTE_STALE_RETRIES
  );
}

export interface CommandEnvelope {
  commandId: string;
  expectedVersion: number;
  payload: unknown;
}

/**
 * Sends one command. A vote rejected as stale was not applied, so it is resent with the same
 * commandId on the server's current version, at most VOTE_STALE_RETRIES times. Any other
 * result ends the loop and is returned as it is.
 */
export async function emitWithStaleRetry(
  event: MutationEvent,
  payload: unknown,
  commandId: string,
  currentVersion: () => number,
  emit: (envelope: CommandEnvelope) => Promise<Ack<{ version: number }>>,
): Promise<Ack<{ version: number }>> {
  let expectedVersion = currentVersion();
  for (let attempt = 0; ; attempt += 1) {
    const ack = await emit({ commandId, expectedVersion, payload });
    if (!shouldRetryStale(event, ack, attempt)) return ack;
    expectedVersion = !ack.ok && ack.version !== undefined ? ack.version : currentVersion();
  }
}

/**
 * Identifies one decision of the evaluation: the round and the vote stage. A pick or a pending
 * vote from an earlier decision never carries over, such as the host's own vote into a tie-break.
 */
export function evaluationPickKey(round: number, vote: PublicVote | null): string {
  return `${String(round)}:${vote?.stage ?? 'host'}`;
}

export function evaluationModeLabel(mode: EvaluationMode): string {
  return mode === 'vote' ? t('Oylama') : t('Oda sahibi seçer');
}

interface EvaluationView {
  vote: PublicVote | null;
  singleComment: boolean;
}

/** Status line under the tweet while comments are judged. */
export function evaluationCopy(
  view: EvaluationView,
  allowed: ReadonlySet<AllowedAction>,
  myVote: string | null,
): string {
  if (view.singleComment) return t('Tek yorum var. Kendiliğinden kazanır.');
  const vote = view.vote;
  if (vote === null) {
    return allowed.has('chooseWinner')
      ? t('Yorumlar açıldı. Kazanan yorumu seç.')
      : t('Oda sahibinin kazanan yorumu seçmesi bekleniyor.');
  }
  const voters = t('Oy veren: {0}', String(vote.votedCount));
  if (vote.stage === 'voting') {
    if (allowed.has('castVote')) return t('Oylama açık. Bir yoruma oy ver. {0}.', voters);
    if (myVote !== null) return t('Oyun alındı. Oylama sürüyor. {0}.', voters);
    return t('Oylama sürüyor. {0}.', voters);
  }
  if (vote.stage === 'tieBreak') {
    return allowed.has('chooseWinner')
      ? t('Oylar eşit. Eşit oy alan yorumlardan birini seç.')
      : t('Oylar eşit. Oda sahibi eşit yorumlardan birini seçecek.');
  }
  return allowed.has('chooseWinner')
    ? t('Kimse oy vermedi. Kazanan yorumu sen seç.')
    : t('Kimse oy vermedi. Oda sahibi kazananı seçecek.');
}

/** Comments the viewer may pick now, or null when every revealed comment is selectable. */
export function selectableIds(vote: PublicVote | null): ReadonlySet<string> | null {
  if (vote?.stage === 'tieBreak') return new Set(vote.tiedIds);
  return null;
}

/** Per-comment totals once voting has closed. Null while ballots are secret. */
export function voteTotals(
  vote: PublicVote | null,
  lastVote: VoteResult | null,
): ReadonlyMap<string, number> | null {
  if (lastVote === null || vote?.stage === 'voting') return null;
  return new Map(lastVote.tally.map((entry) => [entry.instanceId, entry.votes]));
}

/** One line per comment of the latest vote, for the table after the tweet moved on. */
export function lastVoteLines(lastVote: VoteResult, nameOf: (id: string) => string): string[] {
  const perOwner = new Map<string, number>();
  for (const entry of lastVote.tally) {
    perOwner.set(entry.ownerId, (perOwner.get(entry.ownerId) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return lastVote.tally.map((entry) => {
    const index = (seen.get(entry.ownerId) ?? 0) + 1;
    seen.set(entry.ownerId, index);
    const label =
      (perOwner.get(entry.ownerId) ?? 0) > 1
        ? t('{0} · Yorum {1}', nameOf(entry.ownerId), String(index))
        : nameOf(entry.ownerId);
    return `${label}: ${String(entry.votes)} oy`;
  });
}
