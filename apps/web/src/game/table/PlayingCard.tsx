import type { SpecialEffectId } from '@son-yorum/engine';
import type { CSSProperties, Ref } from 'react';
import { cardFamily, cardMarkId, FAMILY_LABEL, type CardFamily } from './cardVisual';
import { CardMark } from './CardMark';

const FACE: Record<CardFamily, string> = {
  comment: 'bg-comment',
  attack: 'bg-attack',
  defense: 'bg-defense',
  utility: 'bg-utility',
};

export function CardFace({
  kind,
  effectId,
  title,
  body,
}: {
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
  title: string;
  body: string;
}) {
  const family = cardFamily(kind, effectId);
  const comment = kind === 'comment';
  return (
    <span
      className={`relative flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-white/30 text-ink shadow-md ${FACE[family]}`}
    >
      <span className="pointer-events-none absolute inset-1 rounded-lg border border-white/25" />
      <span className="flex items-center justify-between px-2 pt-1.5 text-[10px] font-semibold tracking-wide">
        <CardMark markId={cardMarkId(kind, effectId)} />
        <span>{FAMILY_LABEL[family]}</span>
      </span>
      {comment ? null : (
        <span className="grid flex-1 place-items-center py-1">
          <span className="scale-[2.4]">
            <CardMark markId={cardMarkId(kind, effectId)} />
          </span>
        </span>
      )}
      <span className={`flex flex-col px-2 pb-2 ${comment ? 'flex-1 justify-center' : ''}`}>
        <span
          className={`block font-semibold leading-snug ${comment ? 'line-clamp-6 text-sm' : 'line-clamp-2 text-sm'}`}
        >
          {title}
        </span>
        {!comment && body.length > 0 ? (
          <span className="mt-0.5 block line-clamp-2 text-[10px] leading-snug text-ink/90">
            {body}
          </span>
        ) : null}
      </span>
    </span>
  );
}

export function PlayingCard({
  kind,
  effectId,
  title,
  body,
  spoken,
  selected,
  quiet,
  fan,
  arriving = false,
  ref,
  onClick,
}: {
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId;
  title: string;
  body: string;
  spoken: string;
  selected: boolean;
  quiet: boolean;
  fan: number;
  arriving?: boolean | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  onClick: () => void;
}) {
  const style = { '--fan': String(fan) } as CSSProperties;
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={selected}
      aria-label={spoken}
      onClick={onClick}
      style={style}
      className={`hand-card relative h-44 w-36 shrink-0 rounded-xl hover:z-30 focus-visible:z-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected ? 'z-20 ring-2 ring-accent' : ''} ${arriving ? 'draw-arriving' : quiet ? 'opacity-40' : ''}`}
    >
      <CardFace
        kind={kind}
        {...(effectId === undefined ? {} : { effectId })}
        title={title}
        body={body}
      />
    </button>
  );
}
