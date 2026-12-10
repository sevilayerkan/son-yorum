import type { RevealedCommentEntry } from '@son-yorum/engine';
import { useState } from 'react';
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
  expanded = false,
}: {
  animate: boolean;
  delayMs: number;
  title: string;
  kind: 'comment' | 'special';
  effectId?: 'keyboard';
  body: string;
  expanded?: boolean;
}) {
  const face = (
    <CardFace
      kind={kind}
      {...(effectId === undefined ? {} : { effectId })}
      title={title}
      body={body}
      expanded={expanded}
    />
  );
  if (!animate) return <div className={expanded ? 'min-h-44 w-full' : 'h-44 w-36'}>{face}</div>;
  return (
    <div className={expanded ? 'evaluation-card reveal-card w-full' : 'reveal-card h-44 w-36'}>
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
  const [selected, setSelected] = useState<string | null>(null);
  const known = new Set<string>();
  for (const entry of entries) {
    if (entry.keyboardId) known.add(entry.keyboardId);
    for (const card of entry.cards) known.add(card.instanceId);
  }
  const picked = selected !== null && known.has(selected) ? selected : null;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className={EVALUATION_CLASS}>
        {entries.map((entry) => {
          const cards = entry.cards.map((card) => ({
            card,
            delayMs: delays.get(card.instanceId) ?? 0,
          }));
          return (
            <article
              key={entry.playerId}
              className={`min-w-0 rounded-xl bg-surface p-3 ${winningPlayerId === entry.playerId ? 'winner-card' : ''}`}
            >
              <p className="mb-2 text-sm font-semibold">{nameOf(entry.playerId)}</p>
              <div className="flex min-w-0 flex-col gap-2">
                {entry.keyboardText ? (
                  <FlipCard
                    animate={animate}
                    delayMs={delays.get(`${entry.playerId}:keyboard`) ?? 0}
                    kind="special"
                    effectId="keyboard"
                    title="Klavye delikanlısı"
                    body={entry.keyboardText}
                    expanded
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
                    expanded
                  />
                ))}
              </div>
              {entry.flood ? <p className="mt-2 text-xs text-muted">Flood</p> : null}
              {entry.pinned ? <p className="mt-1 text-xs text-muted">Sabitlendi</p> : null}
              {canChoose && entry.keyboardId ? (
                <button
                  className={picked === entry.keyboardId ? 'btn-play mt-2' : 'btn-quiet mt-2'}
                  type="button"
                  aria-pressed={picked === entry.keyboardId}
                  onClick={() => {
                    setSelected(entry.keyboardId);
                  }}
                >
                  Bu yazıyı seç
                </button>
              ) : null}
              {canChoose
                ? entry.cards.map((card) => (
                    <button
                      key={card.instanceId}
                      className={picked === card.instanceId ? 'btn-play mt-2' : 'btn-quiet mt-2'}
                      type="button"
                      aria-pressed={picked === card.instanceId}
                      onClick={() => {
                        setSelected(card.instanceId);
                      }}
                    >
                      Bu yorumu seç
                    </button>
                  ))
                : null}
            </article>
          );
        })}
      </div>
      {canChoose ? (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
          <p className="text-sm">{picked ? 'Bir yorum seçildi.' : 'Bir kazanan yorum seç.'}</p>
          <button
            className={WINNER_CONTROL_CLASS}
            type="button"
            disabled={picked === null}
            onClick={() => {
              if (picked !== null) onChoose(picked);
            }}
          >
            Kazananı onayla
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">Kazanan seçimi oda sahibindedir.</p>
      )}
    </div>
  );
}
