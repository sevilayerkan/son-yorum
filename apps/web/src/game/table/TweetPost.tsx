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
    <article className={`rounded-2xl bg-surface p-4 ${entering ? 'tweet-enter' : ''}`}>
      <header className="mb-3 flex items-center gap-3">
        <span
          className="grid h-10 w-10 place-items-center rounded-full bg-elevated text-sm font-semibold text-accent"
          aria-hidden="true"
        >
          SY
        </span>
        <span>
          <span className="block text-sm font-semibold text-ink">Ortak gönderi</span>
          <span className="block text-xs text-muted">Tur {round}</span>
        </span>
      </header>
      <p className="text-base leading-relaxed text-ink">{text}</p>
    </article>
  );
}
