import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses defaults when env is empty', () => {
    expect(loadConfig({})).toEqual({ port: 3001, corsOrigins: [] });
  });

  it('parses port and comma-separated origins', () => {
    expect(loadConfig({ PORT: '4000', CORS_ORIGINS: 'http://a.test, http://b.test,' })).toEqual({
      port: 4000,
      corsOrigins: ['http://a.test', 'http://b.test'],
    });
  });

  it('rejects invalid ports', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid PORT');
    expect(() => loadConfig({ PORT: '70000' })).toThrow('Invalid PORT');
  });
});
