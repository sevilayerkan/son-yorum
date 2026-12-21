import type { ErrorCode } from '@son-yorum/shared';

/** Transient notices fade; persistent ones (connection, session) stay until resolved. */
export type NoticeKind = 'transient' | 'persistent';

export interface Notice {
  id: number;
  text: string;
  kind: NoticeKind;
}

export const TRANSIENT_NOTICE_MS = 5000;

/** Rejections that a retry will not fix, so the warning must stay visible. */
const PERSISTENT_ACK_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'INVALID_TOKEN',
  'NOT_AUTHENTICATED',
  'ROOM_NOT_FOUND',
  'UNSUPPORTED_SNAPSHOT',
]);

export function ackNoticeKind(code: ErrorCode): NoticeKind {
  return PERSISTENT_ACK_CODES.has(code) ? 'persistent' : 'transient';
}

/** A confirmed action clears a leftover transient warning and keeps persistent ones. */
export function afterSuccess(current: Notice | null): Notice | null {
  return current?.kind === 'transient' ? null : current;
}

/** The timer only removes the transient notice it was started for. */
export function afterExpiry(current: Notice | null, id: number): Notice | null {
  return current?.kind === 'transient' && current.id === id ? null : current;
}
