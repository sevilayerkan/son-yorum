import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cardTipVisible, placeCardTooltip, type TooltipBox } from './cardTooltip';

function boxOf(rect: DOMRect): TooltipBox {
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

/** One viewport-fixed description. It is outside the hand's layout. */
export function CardHelpTip({
  text,
  anchor,
  id = 'card-help',
}: {
  text: string;
  anchor: HTMLElement;
  id?: string;
}) {
  const tipRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const place = (): void => {
      const tip = tipRef.current;
      if (tip === null) return;
      const fan = anchor.closest('[data-hand-fan]');
      const card = anchor.getBoundingClientRect();
      const visible =
        anchor.isConnected &&
        (fan === null || cardTipVisible(boxOf(card), boxOf(fan.getBoundingClientRect())));
      if (!visible) {
        tip.style.visibility = 'hidden';
        return;
      }
      const placed = placeCardTooltip(boxOf(card), boxOf(tip.getBoundingClientRect()), {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      tip.style.visibility = 'visible';
      tip.style.top = `${placed.top}px`;
      tip.style.left = `${placed.left}px`;
    };
    place();
    const fan = anchor.closest('[data-hand-fan]');
    const observer = new ResizeObserver(place);
    observer.observe(anchor);
    if (fan instanceof HTMLElement) observer.observe(fan);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, text]);

  return createPortal(
    <p
      ref={tipRef}
      id={id}
      role="tooltip"
      className="card-tooltip"
      style={{ visibility: 'hidden' }}
    >
      {text}
    </p>,
    document.body,
  );
}
