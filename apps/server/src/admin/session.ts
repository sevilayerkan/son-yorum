import { randomBytes } from 'node:crypto';
import { digest } from './secrets.js';

const SESSION_MS = 2 * 60 * 60 * 1000;
const CSRF_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 32;
const MAX_CSRF = 200;

interface SessionRow {
  csrf: string;
  expiresAt: number;
}

/** In-memory admin sessions. They disappear when the process stops. */
export class AdminSessions {
  private readonly sessions = new Map<string, SessionRow>();
  private readonly csrf = new Map<string, number>();

  constructor(private readonly now: () => number) {}

  issueCsrf(): { token: string; expiresAt: number } {
    this.prune();
    if (this.csrf.size >= MAX_CSRF) this.csrf.clear();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = this.now() + CSRF_MS;
    this.csrf.set(digest(token), expiresAt);
    return { token, expiresAt };
  }

  csrfValid(token: string): boolean {
    const expiresAt = this.csrf.get(digest(token));
    return expiresAt !== undefined && expiresAt > this.now();
  }

  consumeCsrf(token: string): void {
    this.csrf.delete(digest(token));
  }

  open(): { id: string; csrf: string; expiresAt: number } | null {
    this.prune();
    if (this.sessions.size >= MAX_SESSIONS) return null;
    const id = randomBytes(32).toString('base64url');
    const csrf = randomBytes(32).toString('base64url');
    const expiresAt = this.now() + SESSION_MS;
    this.sessions.set(digest(id), { csrf, expiresAt });
    return { id, csrf, expiresAt };
  }

  read(id: string): { csrf: string; expiresAt: number } | null {
    const row = this.sessions.get(digest(id));
    if (row === undefined) return null;
    if (row.expiresAt <= this.now()) {
      this.sessions.delete(digest(id));
      return null;
    }
    return row;
  }

  close(id: string): void {
    this.sessions.delete(digest(id));
  }

  private prune(): void {
    const now = this.now();
    for (const [key, expiresAt] of this.csrf) {
      if (expiresAt <= now) this.csrf.delete(key);
    }
    for (const [key, row] of this.sessions) {
      if (row.expiresAt <= now) this.sessions.delete(key);
    }
  }
}

export const ADMIN_SESSION_MS = SESSION_MS;
