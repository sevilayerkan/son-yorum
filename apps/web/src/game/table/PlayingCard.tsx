import type { SpecialEffectId } from '@son-yorum/engine';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type Ref,
} from 'react';
import type { CardImage } from '../content';
import { LONG_PRESS_MS, pointerDragSuppressesClick } from '../cardPress';
import { cardFamily, cardMarkId, FAMILY_LABEL, type CardFamily } from './cardVisual';
import { CardMark } from './CardMark';
import { EmojiText } from './EmojiText';
import { t } from '../../i18n';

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
  compact = false,
  expanded = false,
  written = false,
  image,
}: {
  kind: 'comment' | 'special';
  effectId?: SpecialEffectId | undefined;
  title: string;
  body: string;
  compact?: boolean | undefined;
  expanded?: boolean | undefined;
  /** A special that carries player text (Klavye delikanlısı): the text reads like a comment. */
  written?: boolean | undefined;
  /** A caps comment: the picture takes the place of the text. */
  image?: CardImage | undefined;
}) {
  const family = cardFamily(kind, effectId);
  const comment = kind === 'comment' || written;
  if (image !== undefined) {
    return (
      <span
        className={`relative flex w-full min-h-0 overflow-hidden rounded-xl border-2 border-white/30 shadow-md ${expanded ? 'h-auto min-h-44' : 'h-full'} ${FACE[family]}`}
      >
        <img
          src={image.src}
          alt={image.alt}
          draggable={false}
          className={`w-full object-contain ${expanded ? 'max-h-80' : 'h-full'}`}
        />
      </span>
    );
  }
  return (
    <span
      className={`relative flex w-full min-h-0 flex-col overflow-hidden rounded-xl border-2 border-white/30 text-card-ink shadow-md ${expanded ? 'h-auto min-h-44' : 'h-full'} ${FACE[family]}`}
    >
      <span className="pointer-events-none absolute inset-1 rounded-lg border border-white/25" />
      <span
        className={`flex shrink-0 items-center justify-between font-semibold tracking-wide ${compact ? 'px-1.5 pt-1 text-[8px]' : 'px-2 pt-1.5 text-[10px]'}`}
      >
        <CardMark markId={cardMarkId(kind, effectId)} />
        <span>{t(FAMILY_LABEL[family])}</span>
      </span>
      {comment ? null : (
        <span className={`grid min-h-0 flex-1 place-items-center ${compact ? 'py-0' : 'py-1'}`}>
          <span className={compact ? 'scale-[1.15]' : 'scale-[2.4]'}>
            <CardMark markId={cardMarkId(kind, effectId)} />
          </span>
        </span>
      )}
      <span
        className={`flex min-h-0 shrink-0 flex-col ${compact ? 'px-1.5 pb-1' : 'px-2 pb-2'} ${comment ? 'flex-1 justify-center' : ''}`}
      >
        <span
          className={`block font-semibold leading-snug ${
            comment
              ? expanded
                ? 'text-sm break-words'
                : 'line-clamp-6 text-sm'
              : compact
                ? 'line-clamp-2 text-[10px]'
                : 'line-clamp-2 text-sm'
          }`}
        >
          <EmojiText text={title} />
        </span>
        {written && body.length > 0 ? (
          <span className="mt-1 block text-[10px] font-semibold tracking-wide text-card-ink/80">
            {body}
          </span>
        ) : null}
        {!comment && body.length > 0 ? (
          <span
            className={`mt-0.5 block line-clamp-2 leading-snug text-card-ink/90 ${compact ? 'text-[8px]' : 'text-[10px]'}`}
          >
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
  help,
  image,
  ref,
  onClick,
  onInspect,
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
  help?: string | undefined;
  image?: CardImage | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  onClick: () => void;
  onInspect?: ((anchor: HTMLElement | null) => void) | undefined;
}) {
  const style = { '--fan': String(fan) } as CSSProperties;
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const inspectRef = useRef(onInspect);
  const open = useRef(false);
  const hold = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const [described, setDescribed] = useState(false);
  useEffect(() => {
    inspectRef.current = onInspect;
  }, [onInspect]);
  const clearHold = (): void => {
    if (hold.current === null) return;
    window.clearTimeout(hold.current);
    hold.current = null;
  };
  const showHelp = (): void => {
    open.current = true;
    setDescribed(true);
    inspectRef.current?.(buttonRef.current);
  };
  const hideHelp = (): void => {
    open.current = false;
    setDescribed(false);
    inspectRef.current?.(null);
  };
  useEffect(() => {
    return () => {
      if (!open.current) return;
      open.current = false;
      inspectRef.current?.(null);
    };
  }, []);
  return (
    <button
      ref={(node) => {
        buttonRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref !== undefined && ref !== null) ref.current = node;
      }}
      type="button"
      aria-pressed={selected}
      aria-describedby={described ? 'card-help' : undefined}
      aria-label={spoken}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') showHelp();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') hideHelp();
      }}
      onFocus={showHelp}
      onBlur={hideHelp}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        suppressClick.current = false;
        dragOrigin.current = { x: event.clientX, y: event.clientY };
        if (event.pointerType === 'mouse' || help === undefined) return;
        clearHold();
        hold.current = window.setTimeout(() => {
          hold.current = null;
          suppressClick.current = true;
          showHelp();
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(event: PointerEvent<HTMLButtonElement>) => {
        const origin = dragOrigin.current;
        if (origin === null) return;
        if (!pointerDragSuppressesClick(event.clientX - origin.x, event.clientY - origin.y)) return;
        suppressClick.current = true;
        clearHold();
      }}
      onPointerUp={clearHold}
      onPointerCancel={() => {
        suppressClick.current = true;
        clearHold();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onClick();
      }}
      style={style}
      className={`hand-card relative h-44 w-36 shrink-0 rounded-xl hover:z-30 focus-visible:z-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected ? 'is-picked z-20 ring-2 ring-accent' : ''} ${arriving ? 'draw-arriving' : ''} ${quiet && !arriving ? 'is-quiet' : ''}`}
    >
      <CardFace
        kind={kind}
        {...(effectId === undefined ? {} : { effectId })}
        title={title}
        body={body}
        image={image}
      />
    </button>
  );
}
