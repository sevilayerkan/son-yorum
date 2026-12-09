import { useLayoutEffect, useState } from 'react';
import { CardBack } from './CardBack';
import { boxFromRect, isUsableBox, type FlightBox } from './drawFlight';
import type { DealPlan } from './motion';

interface Measured {
  from: FlightBox;
  seats: (FlightBox | null)[];
  hand: FlightBox | null;
}

function measure(playerIds: readonly string[]): Measured | null {
  const pile = document.querySelector('[data-draw-pile]');
  if (!(pile instanceof HTMLElement)) return null;
  const from = boxFromRect(pile.getBoundingClientRect());
  if (!isUsableBox(from)) return null;
  const handEl = document.querySelector('[data-hand-fan]');
  const handBox =
    handEl instanceof HTMLElement ? boxFromRect(handEl.getBoundingClientRect()) : null;
  return {
    from,
    hand: handBox !== null && isUsableBox(handBox) ? handBox : null,
    seats: playerIds.map((id) => {
      const el = document.querySelector(`[data-seat-id="${CSS.escape(id)}"]`);
      if (!(el instanceof HTMLElement)) return null;
      const box = boxFromRect(el.getBoundingClientRect());
      return isUsableBox(box) ? box : null;
    }),
  };
}

/** Face-down deal. Local cards travel toward the hand; other hands stay hidden. */
export function DealLayer({ plan, playerIds }: { plan: DealPlan; playerIds: readonly string[] }) {
  const key = playerIds.join(' ');
  const [boxes, setBoxes] = useState<Measured | null>(null);
  useLayoutEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setBoxes(measure(playerIds));
    });
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [key, plan, playerIds]);
  if (boxes === null) return null;
  return (
    <div aria-hidden="true">
      {plan.cards.map((card) => {
        const seat = boxes.seats[card.playerIndex] ?? null;
        const to = card.local && boxes.hand !== null ? boxes.hand : (seat ?? boxes.from);
        return (
          <div
            key={card.id}
            className="deal-card"
            style={{
              left: boxes.from.left,
              top: boxes.from.top,
              animationDelay: `${card.delayMs}ms`,
              ['--dx' as string]: `${to.left - boxes.from.left}px`,
              ['--dy' as string]: `${to.top - boxes.from.top}px`,
            }}
          >
            <CardBack />
            {card.badge !== null ? (
              <span className="absolute -top-2 -right-2 grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-table">
                ×{card.badge}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
