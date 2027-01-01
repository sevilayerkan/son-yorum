import { BrandMark } from '../../site/BrandMark';
import type { CardImage, CardVideo } from '../content';
import { EmojiText } from './EmojiText';
import { PostVideo } from './PostVideo';
import { t } from '../../i18n';

export function TweetPost({
  text,
  round,
  image,
  video,
  autoPlay = false,
  entering = false,
}: {
  text: string;
  round: number;
  /** A photo post: the picture sits above its caption. */
  image?: CardImage | undefined;
  /** A video post: the clip replaces the picture. */
  video?: CardVideo | undefined;
  autoPlay?: boolean;
  entering?: boolean;
}) {
  return (
    <article className={`rounded-2xl bg-surface px-3 py-2.5 ${entering ? 'tweet-enter' : ''}`}>
      <header className="mb-1.5 flex items-center gap-2">
        <BrandMark size={32} />
        <span>
          <span className="block text-sm font-semibold text-ink">{t('Ortak gönderi')}</span>
          <span className="block text-xs text-muted">
            {t('Tur')} {round}
          </span>
        </span>
      </header>
      {video ? (
        <PostVideo key={video.src} video={video} autoPlay={autoPlay} />
      ) : image ? (
        <img
          src={image.src}
          alt={image.alt}
          className="mb-2 max-h-72 w-full rounded-xl bg-table object-contain"
        />
      ) : null}
      <p className="text-base leading-relaxed text-ink">
        <EmojiText text={text} />
      </p>
    </article>
  );
}
