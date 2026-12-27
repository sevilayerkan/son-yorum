import { BrandMark } from '../../site/BrandMark';
import { EmojiText } from './EmojiText';

export function TweetPost({
  text,
  round,
  entering = false,
}: {
  text: string;
  round: number;
  entering?: boolean;
}) {
  return (
    <article className={`rounded-2xl bg-surface px-3 py-2.5 ${entering ? 'tweet-enter' : ''}`}>
      <header className="mb-1.5 flex items-center gap-2">
        <BrandMark size={32} />
        <span>
          <span className="block text-sm font-semibold text-ink">Ortak gönderi</span>
          <span className="block text-xs text-muted">Tur {round}</span>
        </span>
      </header>
      <p className="text-base leading-relaxed text-ink">
        <EmojiText text={text} />
      </p>
    </article>
  );
}
