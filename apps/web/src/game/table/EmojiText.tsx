import { splitEmoji } from './emojiParts';

/** Plain text with emoji one step larger. Screen readers read the text unchanged. */
export function EmojiText({ text }: { text: string }) {
  const parts = splitEmoji(text);
  if (!parts.some((part) => part.emoji)) return <>{text}</>;
  return (
    <>
      {parts.map((part, index) =>
        part.emoji ? (
          <span key={index} className="text-emoji">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
