import { useState } from 'react';
import { MASKED_ROOM_CODE } from '../theme/streamer';
import { useStreamerMode } from '../theme/useStreamerMode';
import { t } from '../i18n';

/**
 * The room code, hidden in streamer mode. `revealable` adds a Göster button for the
 * person at the screen; small toolbar placements stay masked.
 */
export function RoomCode({
  code,
  className,
  revealable = false,
}: {
  code: string;
  className?: string;
  revealable?: boolean;
}) {
  const { on } = useStreamerMode();
  const [shown, setShown] = useState(false);
  if (!on) return <span className={className}>{code}</span>;
  const visible = revealable && shown;
  return (
    <>
      {visible ? (
        <span className={className}>{code}</span>
      ) : (
        <span className={className} aria-label={t('Oda kodu gizli (yayıncı modu)')}>
          <span aria-hidden="true">{MASKED_ROOM_CODE}</span>
        </span>
      )}
      {revealable ? (
        <button
          className="btn-quiet min-h-9 px-3 text-sm"
          type="button"
          aria-pressed={shown}
          onClick={() => {
            setShown((current) => !current);
          }}
        >
          {shown ? t('Kodu gizle') : t('Kodu göster')}
        </button>
      ) : null}
    </>
  );
}
