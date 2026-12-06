import type { SpecialEffectId } from '@son-yorum/engine';
import type { ReactNode } from 'react';

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const SPECIAL_MARKS: Record<SpecialEffectId, ReactNode> = {
  attack_two: (
    <Glyph>
      <path d="M8 19V8" />
      <path d="M5 11l3-3 3 3" />
      <path d="M16 19V8" />
      <path d="M13 11l3-3 3 3" />
    </Glyph>
  ),
  attack_four: (
    <Glyph>
      <path d="M12 3l2.2 6.2L21 12l-6.8 2.8L12 21l-2.2-6.2L3 12l6.8-2.8z" />
    </Glyph>
  ),
  shield: (
    <Glyph>
      <path d="M12 3l7 3v6c0 4.2-2.8 7-7 9-4.2-2-7-4.8-7-9V6z" />
    </Glyph>
  ),
  block: (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path d="M7 17L17 7" />
    </Glyph>
  ),
  edit: (
    <Glyph>
      <path d="M4 20l4.2-1.1L19 8.1 15.9 5 5.1 15.8z" />
      <path d="M14 7l3 3" />
    </Glyph>
  ),
  dm: (
    <Glyph>
      <path d="M4 6h16v12H4z" />
      <path d="M4 7l8 6 8-6" />
    </Glyph>
  ),
  trend: (
    <Glyph>
      <path d="M4 16l5-5 3 3 8-8" />
      <path d="M14 6h6v6" />
    </Glyph>
  ),
  keyboard: (
    <Glyph>
      <path d="M3 8h18v9H3z" />
      <path d="M7 12h.1M12 12h.1M17 12h.1M8 15h8" />
    </Glyph>
  ),
  pin: (
    <Glyph>
      <path d="M9 4h6l-1 6h3l-7 10 1-6H8z" />
    </Glyph>
  ),
  shadow: (
    <Glyph>
      <path d="M14 4a7 7 0 1 0 0 16 6 6 0 0 1 0-16z" />
    </Glyph>
  ),
  retweet: (
    <Glyph>
      <path d="M7 7h9l-2-2" />
      <path d="M16 7l2 2" />
      <path d="M17 17H8l2 2" />
      <path d="M8 17l-2-2" />
    </Glyph>
  ),
  unfollow: (
    <Glyph>
      <circle cx="10" cy="9" r="3" />
      <path d="M4 19c1.2-3 3-4.5 6-4.5" />
      <path d="M16 11h6" />
    </Glyph>
  ),
  hacked: (
    <Glyph>
      <path d="M7 7h8l-2 3h4l-8 7 2-4H7z" />
    </Glyph>
  ),
  note: (
    <Glyph>
      <path d="M7 3h8l4 4v14H7z" />
      <path d="M15 3v4h4M9 12h6M9 16h4" />
    </Glyph>
  ),
  verified: (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 12.5l2.2 2.2 4.8-5" />
    </Glyph>
  ),
  reverse: (
    <Glyph>
      <path d="M8 8h8a4 4 0 0 1 0 8H6" />
      <path d="M9 13l-3 3 3 3" />
    </Glyph>
  ),
  flood: (
    <Glyph>
      <path d="M3 8c2 2 4 2 6 0s4-2 6 0 4 2 6 0" />
      <path d="M3 13c2 2 4 2 6 0s4-2 6 0 4 2 6 0" />
      <path d="M3 18c2 2 4 2 6 0s4-2 6 0 4 2 6 0" />
    </Glyph>
  ),
};

const COMMENT_MARK = (
  <Glyph>
    <path d="M5 6h14v9H9l-4 3z" />
  </Glyph>
);

export function CardMark({ markId }: { markId: string }) {
  if (markId === 'comment') return COMMENT_MARK;
  if (markId in SPECIAL_MARKS) return SPECIAL_MARKS[markId as SpecialEffectId];
  return COMMENT_MARK;
}
