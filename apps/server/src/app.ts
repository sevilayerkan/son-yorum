import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { feedbackSchema } from '@son-yorum/shared';
import { handleAdmin, type AdminRuntime } from './admin/http.js';
import type { FeedbackInput } from './persistence/feedback.js';
import { resolveClientIp } from './security/clientIp.js';

const BODY_LIMIT = 8 * 1024;

export interface AppOptions {
  checkDatabase?: () => Promise<void>;
  corsOrigins?: readonly string[];
  /** Persists a validated message. Delivery to an inbox is a separate, unconfigured step. */
  saveFeedback?: (input: FeedbackInput) => Promise<void>;
  allowFeedback?: (ip: string) => boolean;
  trustedProxies?: readonly string[];
  admin?: AdminRuntime;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function applyCors(req: IncomingMessage, res: ServerResponse, origins: readonly string[]): void {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origins.includes(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'origin');
    res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

/** Plain HTTP server for health and the contact form. Socket.IO attaches to the same server. */
export function createAppServer(options: AppOptions = {}): Server {
  const origins = options.corsOrigins ?? [];
  return createServer((req, res) => {
    const url = req.url?.split('?')[0];
    if (url?.startsWith('/admin')) {
      void handleAdmin(req, res, options.admin);
      return;
    }
    if (req.method === 'GET' && url === '/health') {
      const check = options.checkDatabase ? options.checkDatabase() : Promise.resolve();
      check.then(
        () => {
          sendJson(res, 200, { status: 'ok' });
        },
        () => {
          sendJson(res, 503, { status: 'unavailable' });
        },
      );
      return;
    }

    if (url === '/feedback') {
      applyCors(req, res, origins);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method !== 'POST') {
        sendJson(res, 404, { error: 'not_found' });
        return;
      }
      void handleFeedback(req, res, options);
      return;
    }

    sendJson(res, 404, { error: 'not_found' });
  });
}

async function handleFeedback(
  req: IncomingMessage,
  res: ServerResponse,
  options: AppOptions,
): Promise<void> {
  if (!options.saveFeedback) {
    sendJson(res, 503, { ok: false, delivered: false });
    return;
  }
  const ip = resolveClientIp(
    req.socket.remoteAddress,
    req.headers['x-forwarded-for'],
    options.trustedProxies ?? [],
  );
  if (options.allowFeedback && !options.allowFeedback(ip)) {
    sendJson(res, 429, { ok: false, delivered: false });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req);
  } catch {
    sendJson(res, 413, { ok: false, delivered: false });
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    sendJson(res, 400, { ok: false, delivered: false });
    return;
  }
  const result = feedbackSchema.safeParse(parsed);
  if (!result.success) {
    sendJson(res, 400, { ok: false, delivered: false });
    return;
  }
  try {
    await options.saveFeedback(result.data);
  } catch {
    sendJson(res, 500, { ok: false, delivered: false });
    return;
  }
  sendJson(res, 201, { ok: true, delivered: false });
}
