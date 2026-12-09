import type { CSSProperties } from 'react';
import { CardBack } from './CardBack';
import { drawFlightTransform, type FlightBox } from './drawFlight';
import type { FlightFace } from './playFlight';
import { CardFace } from './PlayingCard';

/** Flyer overlay. Comment faces flip to the branded back; specials may show a public face. */
export function DrawFlightOverlay({
  from,
  to,
  active,
  face = null,
  flipToBack = false,
  badge = null,
}: {
  from: FlightBox;
  to: FlightBox;
  active: boolean;
  face?: FlightFace | null;
  flipToBack?: boolean;
  badge?: number | null;
}) {
  const style: CSSProperties = {
    left: from.left,
    top: from.top,
    width: from.width,
    height: from.height,
    transform: active ? drawFlightTransform(from, to) : 'none',
  };
  const faceNode =
    face === null ? null : (
      <CardFace
        kind={face.kind}
        {...(face.effectId === undefined ? {} : { effectId: face.effectId })}
        title={face.title}
        body={face.body}
      />
    );
  return (
    <div
      aria-hidden="true"
      className={`draw-flight-card${flipToBack ? ' play-flight-3d' : ''}`}
      style={style}
    >
      {faceNode !== null && flipToBack ? (
        <div className={`play-flight-flip${active ? ' is-flipped' : ''}`}>
          <span className="play-flight-front">{faceNode}</span>
          <span className="play-flight-back">
            <CardBack />
          </span>
        </div>
      ) : (
        (faceNode ?? <CardBack />)
      )}
      {badge !== null && badge > 1 ? (
        <span className="absolute -top-2 -right-2 z-10 grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-table">
          {badge}
        </span>
      ) : null}
    </div>
  );
}
