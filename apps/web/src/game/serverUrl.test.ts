import { describe, expect, it } from 'vitest';
import {
  developmentServerUrl,
  feedbackEndpoint,
  productionServerUrl,
  socketEndpoint,
} from './serverUrl';

describe('server URL', () => {
  it('keeps the local development server when nothing is configured', () => {
    expect(developmentServerUrl(undefined)).toBe('http://localhost:3001');
    expect(developmentServerUrl('  ')).toBe('http://localhost:3001');
  });

  it('uses the page origin in production when nothing is configured', () => {
    expect(productionServerUrl(undefined)).toBe('');
    expect(socketEndpoint('')).toBeUndefined();
    expect(feedbackEndpoint('')).toBe('/feedback');
  });

  it('accepts an explicit remote origin', () => {
    expect(productionServerUrl('https://play.example.test/ignored')).toBe(
      'https://play.example.test',
    );
    expect(socketEndpoint('https://play.example.test')).toBe('https://play.example.test');
    expect(feedbackEndpoint('https://play.example.test')).toBe(
      'https://play.example.test/feedback',
    );
  });

  it('rejects a local address, credentials, and a non-http URL in production', () => {
    expect(() => productionServerUrl('http://localhost:3001')).toThrow('local address');
    expect(() => productionServerUrl('http://127.0.0.1:3001')).toThrow('local address');
    expect(() => productionServerUrl('http://[::1]:3001')).toThrow('local address');
    expect(() => productionServerUrl('https://user:secret@play.example.test')).toThrow(
      'credentials',
    );
    expect(() => productionServerUrl('ws://play.example.test')).toThrow('http or https');
    expect(() => productionServerUrl('not a url')).toThrow('absolute');
  });
});
