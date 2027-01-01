import type { SpecialEffectId } from '@son-yorum/engine';
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { pileCardHelp } from '../cardHelp';
import { effectName } from '../labels';
import { CardHelpTip } from './CardHelpTip';
import { CARD_BLURB } from './cardVisual';
import { CardBack } from './CardBack';
import { CardFace } from './PlayingCard';
import { t } from '../../i18n';

function Stack({
  count,
  children,
  pileRef,
  marker = false,
}: {
  count: number;
  children?: ReactNode;
  pileRef?: Ref<HTMLDivElement> | undefined;
  marker?: boolean;
}) {
  const layers = Math.min(3, Math.max(count, 1));
  return (
    <div
      ref={pileRef}
      {...(marker ? { 'data-draw-pile': '' } : {})}
      className="pile-stack relative overflow-visible"
    >
      {count === 0 ? (
        <div className="grid h-full w-full place-items-center rounded-xl border border-dashed border-border text-xs text-muted">
          {t('boş')}
        </div>
      ) : (
        Array.from({ length: layers }, (_, index) => (
          <div
            key={index}
            className={`pile-card absolute${marker && index === layers - 1 ? ' draw-card-hat' : ''}`}
            style={{ left: index * 4, top: (layers - index) * 3 }}
          >
            <CardBack />
          </div>
        ))
      )}
      {children}
      {count > 0 ? (
        <span className="absolute top-0 right-0 z-10 grid h-6 min-w-6 translate-x-1/3 -translate-y-1/3 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-table">
          {count}
        </span>
      ) : null}
    </div>
  );
}

const PILE_HELP_ID = 'pile-card-help';

/** The open special on the discard pile. Hover, focus or a tap shows its full description. */
function OpenSpecial({ effectId }: { effectId: SpecialEffectId }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const show = (): void => {
    setAnchor(ref.current);
  };
  const hide = (): void => {
    setAnchor(null);
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="pile-card absolute top-0 left-1 z-[5] block cursor-help overflow-hidden rounded-xl p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-label={t('Son açık kart: {0}. Açıklamayı göster.', effectName(effectId))}
        aria-describedby={anchor === null ? undefined : PILE_HELP_ID}
        aria-expanded={anchor !== null}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') show();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') hide();
        }}
        onFocus={show}
        onBlur={hide}
        onClick={() => {
          if (anchor === null) show();
          else hide();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') hide();
        }}
      >
        <CardFace
          kind="special"
          effectId={effectId}
          title={effectName(effectId)}
          body={t(CARD_BLURB[effectId])}
          compact
        />
      </button>
      {anchor !== null ? (
        <CardHelpTip text={pileCardHelp(effectId)} anchor={anchor} id={PILE_HELP_ID} />
      ) : null}
    </>
  );
}

/**
 * Draw pile is card backs. The discard face is the last public special, never a hidden comment.
 */
export function Piles({
  drawCount,
  discardCount,
  lastEffect,
  drawPileRef,
  discardPileRef,
  submitRef,
  submitCount = 0,
  compact = false,
}: {
  drawCount: number;
  discardCount: number;
  lastEffect: SpecialEffectId | null;
  drawPileRef?: Ref<HTMLDivElement> | undefined;
  discardPileRef?: Ref<HTMLDivElement> | undefined;
  submitRef?: Ref<HTMLDivElement> | undefined;
  submitCount?: number | undefined;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className="flex w-full min-w-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 px-2 text-xs text-muted">
        <div ref={drawPileRef} data-draw-pile="">
          {t('Çekme')} · {drawCount}
        </div>
        <div ref={submitRef}>
          {t('Yorumlar')} · {submitCount}
        </div>
        <div ref={discardPileRef}>
          {t('Atık')} · {discardCount}
        </div>
      </div>
    );
  }
  return (
    <div className="pile-row flex w-full min-w-0 items-end justify-center gap-2 overflow-visible px-2 sm:gap-6 sm:px-4">
      <div className="flex flex-col items-center gap-1">
        <Stack count={drawCount} pileRef={drawPileRef} marker />
        <span className="text-xs text-muted">
          {t('Çekme')} · {drawCount}
        </span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <div ref={submitRef} className="pile-stack relative overflow-visible">
          {submitCount > 0 ? (
            <Stack count={submitCount} />
          ) : (
            <div className="pile-card rounded-xl border border-dashed border-border" />
          )}
        </div>
        <span className="text-xs text-muted">
          {t('Yorumlar')} · {submitCount}
        </span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <Stack count={discardCount} pileRef={discardPileRef}>
          {lastEffect !== null && discardCount > 0 ? (
            <OpenSpecial key={lastEffect} effectId={lastEffect} />
          ) : null}
        </Stack>
        <span className="text-xs text-muted">
          {lastEffect !== null && discardCount > 0 ? t('Son açık kart') : t('Atık')} ·{' '}
          {discardCount}
        </span>
      </div>
    </div>
  );
}
