import { useRef, useState } from 'react';
import { t } from '../../i18n';
import type { CardVideo } from '../content';

/** A short looping clip. It starts silent, and never by itself when motion is off. */
export function PostVideo({ video, autoPlay }: { video: CardVideo; autoPlay: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(autoPlay);
  const [muted, setMuted] = useState(true);
  return (
    <div className="mb-2">
      <video
        ref={ref}
        src={video.src}
        poster={video.poster}
        aria-label={video.alt}
        className="max-h-72 w-full rounded-xl bg-table object-contain"
        autoPlay={autoPlay}
        muted={muted}
        loop
        playsInline
        preload="auto"
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
        }}
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="btn-quiet min-h-11 px-3 text-sm"
          onClick={() => {
            if (playing) ref.current?.pause();
            else void ref.current?.play().catch(() => undefined);
          }}
        >
          {playing ? t('Videoyu durdur') : t('Videoyu oynat')}
        </button>
        <button
          type="button"
          className="btn-quiet min-h-11 px-3 text-sm"
          onClick={() => {
            setMuted(!muted);
          }}
        >
          {muted ? t('Sesi aç') : t('Sesi kapat')}
        </button>
      </div>
    </div>
  );
}
