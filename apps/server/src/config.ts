import { compileTrustedProxies } from './security/clientIp.js';

export interface ServerConfig {
  port: number;
  corsOrigins: string[];
  databaseUrl: string;
  /** Reverse proxies allowed to supply X-Forwarded-For. Empty means the TCP peer is the client. */
  trustedProxies: string[];
  /** How long a disconnected player is waited for before automatic actions and owner transfer. */
  disconnectGraceMs: number;
  /** How long a room with nobody connected is kept. */
  roomTtlMs: number;
  sweepIntervalMs: number;
  /** Create/join/resume requests per IP and minute; friends often share one IP. */
  entryRequestsPerMinute: number;
  /** Closed analytics rooms older than this are deleted. Open rooms are kept. */
  analyticsRetentionDays: number;
  /**
   * Raw admin credential. Null disables every admin route.
   * The value is never returned to a client.
   */
  adminToken: string | null;
  /** HttpOnly admin cookies add Secure when the process is in production. */
  adminCookieSecure: boolean;
}

function trustedFromEnv(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') return [];
  const entries = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  compileTrustedProxies(entries);
  return entries;
}

function intFromEnv(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new Error(`Invalid ${key}: ${raw}`);
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT ?? ''}`);
  }
  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return {
    port,
    corsOrigins,
    databaseUrl: env.DATABASE_URL ?? '',
    disconnectGraceMs: intFromEnv(env, 'DISCONNECT_GRACE_MS', 30_000),
    roomTtlMs: intFromEnv(env, 'ROOM_TTL_MS', 2 * 60 * 60 * 1000),
    sweepIntervalMs: intFromEnv(env, 'SWEEP_INTERVAL_MS', 60_000),
    entryRequestsPerMinute: intFromEnv(env, 'ENTRY_REQUESTS_PER_MINUTE', 60),
    trustedProxies: trustedFromEnv(env.TRUSTED_PROXIES),
    analyticsRetentionDays: retentionDays(env),
    adminToken: adminToken(env),
    adminCookieSecure: env.NODE_ENV === 'production',
  };
}

function adminToken(env: NodeJS.ProcessEnv): string | null {
  const raw = env.ADMIN_TOKEN;
  if (raw === undefined) return null;
  const token = raw.trim();
  if (token === '') return null;
  if (token.length < 32) throw new Error('Invalid ADMIN_TOKEN');
  return token;
}

function retentionDays(env: NodeJS.ProcessEnv): number {
  const value = intFromEnv(env, 'ANALYTICS_RETENTION_DAYS', 365);
  if (value < 1) {
    throw new Error(`Invalid ANALYTICS_RETENTION_DAYS: ${env.ANALYTICS_RETENTION_DAYS ?? ''}`);
  }
  return value;
}
