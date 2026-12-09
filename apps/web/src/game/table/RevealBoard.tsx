import type { RevealedCommentEntry } from '@son-yorum/engine';
import { CardBack } from './CardBack';
import { EVALUATION_CLASS, WINNER_CONTROL_CLASS } from './handLayout';
import { CardFace } from './PlayingCard';

function staggerDelays(entries: readonly RevealedCommentEntry[]): Map<string, number> {
  const delays = new Map<string, number>();
  let index = 0;
  for (const entry of entries) {
    if (entry.keyboardText !== null) {
      delays.set(`${entry.playerId}:keyboard`, Math.min(index, 6) * 50);
      index += 1;
    }
    for (const card of entry.cards) {
      delays.set(card.instanceId, Math.min(index, 6) * 50);
      index += 1;
    }
  }
  return delays;
}

function FlipCard({
  animate,
  delayMs,
  title,
  kind,
  effectId,
  body,
}: {
  animate: boolean;
  delayMs: number;
  title: string;
  kind: 'comment' | 'special';
  effectId?: 'keyboard';
  body: string;
}) {
  const face = (
    <CardFace
      kind={kind}
      {...(effectId === undefined ? {} : { effectId })}
      title={title}
      body={body}
    />
  );
  if (!animate) return <div className="h-44 w-36">{face}</div>;
  return (
    <div className="reveal-card h-44 w-36">
      <div className="reveal-inner is-dealt" style={{ animationDelay: `${delayMs}ms` }}>
        <div className="reveal-face">
          <CardBack />
        </div>
        <div className="reveal-face reveal-front">{face}</div>
      </div>
    </div>
  );
}

/** Revealed comments only. The flip starts after the server has opened them. */
export function RevealBoard({
  entries,
  animate,
  nameOf,
  textOf,
  canChoose,
  winningPlayerId,
  onChoose,
}: {
  entries: readonly RevealedCommentEntry[];
  animate: boolean;
  nameOf: (id: string) => string;
  textOf: (contentId: string) => string;
  canChoose: boolean;
  winningPlayerId: string | null;
  onChoose: (instanceId: string) => void;
}) {
  const delays = staggerDelays(entries);
  return (
    <div className={EVALUATION_CLASS}>
      {entries.map((entry) => {
        const cards = entry.cards.map((card) => ({
          card,
          delayMs: delays.get(card.instanceId) ?? 0,
        }));
        return (
          <article
            key={entry.playerId}
            className={`rounded-xl bg-surface p-3 ${winningPlayerId === entry.playerId ? 'winner-card' : ''}`}
          >
            <p className="mb-2 text-sm font-semibold">{nameOf(entry.playerId)}</p>
            <div className="flex flex-wrap gap-2">
              {entry.keyboardText ? (
                <FlipCard
                  animate={animate}
                  delayMs={delays.get(`${entry.playerId}:keyboard`) ?? 0}
                  kind="special"
                  effectId="keyboard"
                  title="Klavye delikanlısı"
                  body={entry.keyboardText}
                />
              ) : null}
              {cards.map(({ card, delayMs }) => (
                <FlipCard
                  key={card.instanceId}
                  animate={animate}
                  delayMs={delayMs}
                  kind="comment"
                  title={textOf(card.contentId)}
                  body=""
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              {entry.flood ? 'Flood · ' : ''}
              {entry.pinned ? 'Sabitlendi' : ''}
            </p>
            {canChoose
              ? entry.cards.map((card) => (
                  <button
                    key={card.instanceId}
                    className={WINNER_CONTROL_CLASS}
                    type="button"
                    onClick={() => {
                      onChoose(card.instanceId);
                    }}
                  >
                    Bu yorum kazansın
                  </button>
                ))
              : null}
            {canChoose && entry.keyboardId ? (
              <button
                className={WINNER_CONTROL_CLASS}
                type="button"
                onClick={() => {
                  onChoose(entry.keyboardId ?? '');
                }}
              >
                Bu yazı kazansın
              </button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
