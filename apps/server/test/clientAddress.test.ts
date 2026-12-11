import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@son-yorum/shared';
import { createAppServer } from '../src/app.js';
import { startTestServer, type TestServer } from './harness.js';

const FEEDBACK = { category: 'bug', email: '', message: 'Bir deneme mesajı' };

describe('feedback client address', () => {
  const seen: string[] = [];
  const server = createAppServer({
    trustedProxies: ['127.0.0.1', '::1'],
    allowFeedback: (ip) => {
      seen.push(ip);
      return true;
    },
    saveFeedback: () => Promise.resolve(),
  });
  let baseUrl = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  });

  async function post(headers: Record<string, string> = {}): Promise<void> {
    const response = await fetch(`${baseUrl}/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(FEEDBACK),
    });
    expect(response.status).toBe(201);
  }

  it('uses the forwarded client from the loopback proxy and ignores a spoofed edge header', async () => {
    seen.length = 0;
    await post({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9', 'cf-connecting-ip': '198.51.100.1' });
    expect(seen).toEqual(['203.0.113.9']);
  });

  it('falls back to the proxy when the forwarded address is malformed', async () => {
    seen.length = 0;
    await post({ 'x-forwarded-for': 'not-an-ip' });
    expect(seen).toEqual(['127.0.0.1']);
  });
});

describe('untrusted feedback peer', () => {
  const seen: string[] = [];
  const server = createAppServer({
    allowFeedback: (ip) => {
      seen.push(ip);
      return true;
    },
    saveFeedback: () => Promise.resolve(),
  });
  let baseUrl = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  });

  it('ignores a client-supplied forwarding header', async () => {
    const response = await fetch(`${baseUrl}/feedback`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.9',
        'cf-connecting-ip': '198.51.100.1',
      },
      body: JSON.stringify(FEEDBACK),
    });
    expect(response.status).toBe(201);
    expect(seen).toEqual(['127.0.0.1']);
  });
});

async function createRoom(url: string, forwardedFor: string): Promise<Ack> {
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(url, {
    transports: ['websocket'],
    forceNew: true,
    extraHeaders: { 'x-forwarded-for': forwardedFor },
  });
  try {
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => {
        resolve();
      });
      socket.once('connect_error', reject);
    });
    return await socket.emitWithAck('room:create', { nickname: 'Deneme' });
  } finally {
    socket.disconnect();
  }
}

describe('entry rate limit behind a trusted proxy', () => {
  let ctx: TestServer;

  beforeAll(async () => {
    ctx = await startTestServer({
      trustedProxies: ['127.0.0.1', '::1'],
      entryRequestsPerMinute: 1,
    });
  });

  afterAll(async () => {
    await ctx.server.close();
    await ctx.pool.end();
  });

  it('gives each forwarded client its own bucket', async () => {
    const first = await createRoom(ctx.url, '203.0.113.10');
    const other = await createRoom(ctx.url, '203.0.113.11');
    const again = await createRoom(ctx.url, '203.0.113.10');
    expect(first.ok).toBe(true);
    expect(other.ok).toBe(true);
    expect(again).toMatchObject({ ok: false, errorCode: 'RATE_LIMITED' });
  });
});

describe('entry rate limit without a trusted proxy', () => {
  let ctx: TestServer;

  beforeAll(async () => {
    ctx = await startTestServer({ entryRequestsPerMinute: 1 });
  });

  afterAll(async () => {
    await ctx.server.close();
    await ctx.pool.end();
  });

  it('keeps spoofed headers on the same TCP peer bucket', async () => {
    const first = await createRoom(ctx.url, '203.0.113.10');
    const spoofed = await createRoom(ctx.url, '198.51.100.8');
    expect(first.ok).toBe(true);
    expect(spoofed).toMatchObject({ ok: false, errorCode: 'RATE_LIMITED' });
  });
});
