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
      trustedProxies: [],
      analyticsRetentionDays: 365,
      adminToken: null,
      adminCookieSecure: false,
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
    expect(() => loadConfig({ TRUSTED_PROXIES: 'not-an-ip' })).toThrow('Invalid TRUSTED_PROXIES');
    expect(() => loadConfig({ TRUSTED_PROXIES: '127.0.0.1/99' })).toThrow(
      'Invalid TRUSTED_PROXIES',
    );
    expect(() => loadConfig({ ANALYTICS_RETENTION_DAYS: '0' })).toThrow(
      'Invalid ANALYTICS_RETENTION_DAYS',
    );
    expect(loadConfig({ ANALYTICS_RETENTION_DAYS: '90' }).analyticsRetentionDays).toBe(90);
    expect(() => loadConfig({ ADMIN_TOKEN: 'too-short' })).toThrow('Invalid ADMIN_TOKEN');
  });

  it('keeps admin disabled until a long token is configured', () => {
    expect(loadConfig({ ADMIN_TOKEN: '   ' }).adminToken).toBeNull();
    const token = 'a'.repeat(32);
    expect(loadConfig({ ADMIN_TOKEN: token, NODE_ENV: 'production' })).toMatchObject({
      adminToken: token,
      adminCookieSecure: true,
    });
  });

  it('parses trusted proxy addresses and prefixes', () => {
    expect(
      loadConfig({ TRUSTED_PROXIES: '127.0.0.1, ::1, 203.0.113.0/24' }).trustedProxies,
    ).toEqual(['127.0.0.1', '::1', '203.0.113.0/24']);
  });
});
