import { describe, expect, it } from 'vitest';
import {
  ackNoticeKind,
  afterExpiry,
  afterSuccess,
  TRANSIENT_NOTICE_MS,
  type Notice,
} from './notice';

const stale: Notice = { id: 1, text: 'Masa güncellendi, hamleni tekrar dene.', kind: 'transient' };
const offline: Notice = {
  id: 2,
  text: 'Sunucuya bağlanılamadı. Sunucu çalışıyor mu?',
  kind: 'persistent',
};

describe('BUG-005: transient warnings', () => {
  it('treats stale-state and move rejections as transient', () => {
    expect(TRANSIENT_NOTICE_MS).toBe(5000);
    expect(ackNoticeKind('STALE_VERSION')).toBe('transient');
    expect(ackNoticeKind('NOT_YOUR_TURN')).toBe('transient');
    expect(ackNoticeKind('INVALID_TARGET')).toBe('transient');
  });

  it('keeps session failures persistent', () => {
    expect(ackNoticeKind('INVALID_TOKEN')).toBe('persistent');
    expect(ackNoticeKind('NOT_AUTHENTICATED')).toBe('persistent');
    expect(ackNoticeKind('ROOM_NOT_FOUND')).toBe('persistent');
  });

  it('clears a transient warning after a successful action only', () => {
    expect(afterSuccess(stale)).toBeNull();
    expect(afterSuccess(offline)).toBe(offline);
    expect(afterSuccess(null)).toBeNull();
  });

  it('expires only the transient warning its timer belongs to', () => {
    expect(afterExpiry(stale, 1)).toBeNull();
    const newer: Notice = { ...stale, id: 3 };
    expect(afterExpiry(newer, 1)).toBe(newer);
    expect(afterExpiry(offline, 2)).toBe(offline);
    expect(afterExpiry(null, 1)).toBeNull();
  });
});
