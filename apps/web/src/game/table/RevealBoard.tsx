import type { RevealedCommentEntry } from '@son-yorum/engine';
import type { ReactNode } from 'react';
import { cardImage, type CardImage } from '../content';
import { CardBack } from './CardBack';
import { EVALUATION_CLASS } from './handLayout';
import { CardFace } from './PlayingCard';
import { t } from '../../i18n';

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
  written = false,
  image,
}: {
  animate: boolean;
  delayMs: number;
  title: string;
  kind: 'comment' | 'special';
  effectId?: 'keyboard';
  body: string;
  expanded?: boolean;
  written?: boolean;
  image?: CardImage | undefined;
}) {
  const face = (
    <CardFace
      kind={kind}
      {...(effectId === undefined ? {} : { effectId })}
      title={title}
      body={body}
      expanded={expanded}
      written={written}
      image={image}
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

function SelectableComment({
  selected,
  canChoose,
  label,
  chooseLabel,
  votes,
  onSelect,
  children,
}: {
  selected: boolean;
  canChoose: boolean;
  label: string | null;
  chooseLabel: string;
  votes: number | null;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-2 rounded-xl border p-2 ${selected ? 'border-accent shadow-[inset_0_0_0_2px_var(--sy-accent)]' : 'border-border'}`}
    >
      {label !== null ? (
        <p className="flex items-center gap-1 text-xs font-semibold text-ink">
          {selected ? (
            <span aria-hidden="true" className="text-accent">
              ✓
            </span>
          ) : null}
          {label}
        </p>
      ) : null}
      {children}
      {votes !== null ? (
        <p className="text-xs font-semibold text-ink">{`${String(votes)} oy`}</p>
      ) : null}
      {canChoose ? (
        <button
          className={selected ? 'btn-play' : 'btn-quiet'}
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
        >
          {selected ? (
            <>
              <span aria-hidden="true">✓ </span>
              {t('Seçildi')}
            </>
          ) : (
            chooseLabel
          )}
        </button>
      ) : null}
    </div>
  );
}

/** Revealed comments only. Each choice stays inside its own comment. */
export function RevealBoard({
  entries,
  animate,
  nameOf,
  textOf,
  canChoose,
  winningPlayerId,
  selected,
  onSelect,
  voting = false,
  selectable = null,
  votes = null,
}: {
  entries: readonly RevealedCommentEntry[];
  animate: boolean;
  nameOf: (id: string) => string;
  textOf: (contentId: string) => string;
  canChoose: boolean;
  winningPlayerId: string | null;
  selected: string | null;
  onSelect: (instanceId: string) => void;
  /** The pick is a vote, so the buttons say so. */
  voting?: boolean;
  /** Tie-break: only these comments can be picked. Null means all. */
  selectable?: ReadonlySet<string> | null;
  /** Per-comment totals after voting closed. Null while votes are secret. */
  votes?: ReadonlyMap<string, number> | null;
}) {
  const canPick = (instanceId: string): boolean =>
    canChoose && (selectable === null || selectable.has(instanceId));
  const votesOf = (instanceId: string): number | null => votes?.get(instanceId) ?? null;
  const delays = staggerDelays(entries);
  const known = new Set<string>();
  for (const entry of entries) {
    if (entry.keyboardId) known.add(entry.keyboardId);
    for (const card of entry.cards) known.add(card.instanceId);
  }
  const picked = selected !== null && known.has(selected) && canPick(selected) ? selected : null;
  return (
    <div className={EVALUATION_CLASS}>
      {entries.map((entry) => (
        <article
          key={entry.playerId}
          className={`min-w-0 rounded-xl bg-surface p-3 ${entry.flood ? 'lg:col-span-2 xl:col-span-3' : ''} ${winningPlayerId === entry.playerId ? 'winner-card' : ''}`}
        >
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold">{nameOf(entry.playerId)}</p>
            {entry.flood ? <p className="text-xs text-muted">{t('Flood · 2 yorum')}</p> : null}
          </div>
          <div
            className={
              entry.flood ? 'grid min-w-0 gap-3 sm:grid-cols-2' : 'flex min-w-0 flex-col gap-2'
            }
          >
            {entry.keyboardId !== null && entry.keyboardText !== null ? (
              <SelectableComment
                selected={picked === entry.keyboardId}
                canChoose={canPick(entry.keyboardId)}
                label={null}
                chooseLabel={voting ? t('Bu yazıya oy ver') : t('Bu yazıyı seç')}
                votes={votesOf(entry.keyboardId)}
                onSelect={() => {
                  if (entry.keyboardId !== null) onSelect(entry.keyboardId);
                }}
              >
                <FlipCard
                  animate={animate}
                  delayMs={delays.get(`${entry.playerId}:keyboard`) ?? 0}
                  kind="special"
                  effectId="keyboard"
                  title={entry.keyboardText}
                  body={t('Klavye delikanlısı')}
                  expanded
                  written
                />
              </SelectableComment>
            ) : null}
            {entry.cards.map((card, index) => (
              <SelectableComment
                key={card.instanceId}
                selected={picked === card.instanceId}
                canChoose={canPick(card.instanceId)}
                label={entry.flood ? t('Yorum {0}', String(index + 1)) : null}
                chooseLabel={voting ? t('Bu yoruma oy ver') : t('Bu yorumu seç')}
                votes={votesOf(card.instanceId)}
                onSelect={() => {
                  onSelect(card.instanceId);
                }}
              >
                <FlipCard
                  animate={animate}
                  delayMs={delays.get(card.instanceId) ?? 0}
                  kind="comment"
                  title={textOf(card.contentId)}
                  image={cardImage(card.contentId)}
                  body=""
                  expanded
                />
              </SelectableComment>
            ))}
          </div>
          {entry.pinned ? <p className="mt-2 text-xs text-muted">{t('Sabitlendi')}</p> : null}
        </article>
      ))}
    </div>
  );
}
