import { graphemeLength } from '@son-yorum/shared';

const KEYBOARD_MAX = 280;

/** Lightweight Turkish-aware folding for keyword overlap. Not a humor model. */
export function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9çğıöşü\s]/g, ' ');
}

export function tokensOf(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const token of normalizeText(text).split(/\s+/)) {
    if (token.length >= 3) tokens.add(token);
  }
  return tokens;
}

export function relevance(
  tweet: { text: string; tags: readonly string[] } | null,
  comment: { text: string; tags: readonly string[] },
): number {
  if (tweet === null) return 0;
  let score = 0;
  const tweetTokens = tokensOf(tweet.text);
  for (const token of tokensOf(comment.text)) {
    if (tweetTokens.has(token)) score += 2;
  }
  for (const tag of comment.tags) {
    if (tweet.tags.includes(tag)) score += 3;
  }
  return score;
}

export function clipGraphemes(text: string): string {
  const trimmed = text.trim();
  if (graphemeLength(trimmed) <= KEYBOARD_MAX) return trimmed;
  const parts = Array.from(new Intl.Segmenter('tr', { granularity: 'grapheme' }).segment(trimmed));
  return parts
    .slice(0, KEYBOARD_MAX)
    .map((part) => part.segment)
    .join('');
}
