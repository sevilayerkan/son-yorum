import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses defaults when env is empty', () => {
    expect(loadConfig({})).toEqual({
      port: 3001,
      corsOrigins: [],
      databaseUrl: '',
      disconnectGraceMs: 30_000,
      roomTtlMs: 2 * 60 * 60 * 1000,
      sweepIntervalMs: 60_000,
      entryRequestsPerMinute: 60,
    });
  });

  it('parses port, origins and durations', () => {
    expect(
      loadConfig({
        PORT: '4000',
        CORS_ORIGINS: 'http://a.test, http://b.test,',
        DISCONNECT_GRACE_MS: '1000',
      }),
    ).toMatchObject({
      port: 4000,
      corsOrigins: ['http://a.test', 'http://b.test'],
      disconnectGraceMs: 1000,
    });
  });

  it('rejects invalid values', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid PORT');
    expect(() => loadConfig({ PORT: '70000' })).toThrow('Invalid PORT');
    expect(() => loadConfig({ ROOM_TTL_MS: '-5' })).toThrow('Invalid ROOM_TTL_MS');
  });
});
