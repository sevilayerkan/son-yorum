/** One emoji cluster: a pictograph with skin tone, variation and ZWJ parts, or a flag pair. */
const EMOJI =
  /\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\u20E3)*(?:\u200D\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)*)*|\p{Regional_Indicator}{2}/gu;

export interface TextPart {
  text: string;
  emoji: boolean;
}

/** Splits text so emoji can be drawn a little larger than the words around them. */
export function splitEmoji(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(EMOJI)) {
    const start = match.index;
    if (start > last) parts.push({ text: text.slice(last, start), emoji: false });
    parts.push({ text: match[0], emoji: true });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), emoji: false });
  return parts;
}
