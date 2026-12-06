import type { CSSProperties } from 'react';
import { CardBack } from './CardBack';
import { drawFlightTransform, type FlightBox } from './drawFlight';

/** Face-down flyer. Never carries hidden card content. */
export function DrawFlightOverlay({
  from,
  to,
  active,
}: {
  from: FlightBox;
  to: FlightBox;
  active: boolean;
}) {
  const style: CSSProperties = {
    left: from.left,
    top: from.top,
    width: from.width,
    height: from.height,
    transform: active ? drawFlightTransform(from, to) : 'none',
  };
  return (
    <div aria-hidden="true" className="draw-flight-card" style={style}>
      <CardBack />
    </div>
  );
}
