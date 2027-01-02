import type { SessionInfo } from '@son-yorum/shared';

const key = (code: string): string => `son-yorum:${code}`;

/** Used when the browser blocks storage, as some do inside another site's iframe. */
const memory = new Map<string, string>();

export function saveSession(session: SessionInfo): void {
  const raw = JSON.stringify(session);
  try {
    sessionStorage.setItem(key(session.roomCode), raw);
  } catch {
    memory.set(key(session.roomCode), raw);
  }
}

function readRaw(code: string): string | null {
  try {
    return sessionStorage.getItem(key(code)) ?? memory.get(key(code)) ?? null;
  } catch {
    return memory.get(key(code)) ?? null;
  }
}

export function loadSession(code: string): SessionInfo | null {
  const raw = readRaw(code);
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as SessionInfo;
    return parsed.roomCode === code && parsed.token ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSession(code: string): void {
  memory.delete(key(code));
  try {
    sessionStorage.removeItem(key(code));
  } catch {
    // Blocked storage never held the session.
  }
}
