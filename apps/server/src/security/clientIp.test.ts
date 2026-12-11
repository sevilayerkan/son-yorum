import { describe, expect, it } from 'vitest';
import { KeyedRateLimiter } from './rateLimit.js';
import { canonicalIp, resolveClientIp } from './clientIp.js';

const LOCAL = ['127.0.0.1', '::1'];

describe('resolveClientIp', () => {
  it('uses the TCP peer when no proxy is trusted, even if a header is present', () => {
    expect(resolveClientIp('198.51.100.8', '203.0.113.10', [])).toBe('198.51.100.8');
    expect(resolveClientIp('198.51.100.8', undefined, [])).toBe('198.51.100.8');
  });

  it('ignores a spoofed header from an untrusted peer', () => {
    const spoofed = resolveClientIp('203.0.113.4', '198.51.100.9', []);
    const direct = resolveClientIp('203.0.113.4', '1.2.3.4, 198.51.100.9', []);
    expect(spoofed).toBe('203.0.113.4');
    expect(direct).toBe('203.0.113.4');
  });

  it('reads the rightmost untrusted hop from a trusted proxy', () => {
    expect(resolveClientIp('127.0.0.1', '203.0.113.10', LOCAL)).toBe('203.0.113.10');
    expect(resolveClientIp('127.0.0.1', '1.2.3.4, 203.0.113.10', LOCAL)).toBe('203.0.113.10');
  });

  it('skips malformed hops and falls back to the proxy when none are valid', () => {
    expect(resolveClientIp('127.0.0.1', '999.1.1.1, not-an-ip, 198.51.100.4', LOCAL)).toBe(
      '198.51.100.4',
    );
    expect(resolveClientIp('127.0.0.1', '%%%', LOCAL)).toBe('127.0.0.1');
    expect(resolveClientIp('127.0.0.1', '01.2.3.4', LOCAL)).toBe('127.0.0.1');
  });

  it('normalizes IPv4-mapped peers and IPv6 clients', () => {
    expect(canonicalIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(resolveClientIp('::ffff:127.0.0.1', '203.0.113.20', ['127.0.0.1'])).toBe('203.0.113.20');
    expect(resolveClientIp('::1', '2001:db8::8', ['::1'])).toBe(
      '2001:0db8:0000:0000:0000:0000:0000:0008',
    );
    expect(resolveClientIp('[2001:db8::1]', undefined, [])).toBe(
      '2001:0db8:0000:0000:0000:0000:0000:0001',
    );
  });

  it('trusts an address inside a configured prefix', () => {
    expect(resolveClientIp('203.0.113.50', '198.51.100.7', ['203.0.113.0/24'])).toBe(
      '198.51.100.7',
    );
    expect(resolveClientIp('198.51.100.7', '203.0.113.50', ['203.0.113.0/24'])).toBe(
      '198.51.100.7',
    );
  });

  it('keeps independent rate-limit buckets for two clients behind one proxy', () => {
    const limiter = new KeyedRateLimiter(1, 0, () => 0);
    const first = resolveClientIp('127.0.0.1', '203.0.113.10', LOCAL);
    const second = resolveClientIp('127.0.0.1', '203.0.113.11', LOCAL);
    expect(limiter.take(first)).toBe(true);
    expect(limiter.take(second)).toBe(true);
    expect(limiter.take(first)).toBe(false);
    expect(limiter.take(second)).toBe(false);
  });

  it('returns unknown for a missing peer and does not accept the header', () => {
    expect(resolveClientIp(undefined, '203.0.113.10', LOCAL)).toBe('unknown');
  });
});
