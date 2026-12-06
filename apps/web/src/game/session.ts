import type { SessionInfo } from '@son-yorum/shared';

const key = (code: string): string => `son-yorum:${code}`;

export function saveSession(session: SessionInfo): void {
  sessionStorage.setItem(key(session.roomCode), JSON.stringify(session));
}

export function loadSession(code: string): SessionInfo | null {
  const raw = sessionStorage.getItem(key(code));
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as SessionInfo;
    return parsed.roomCode === code && parsed.token ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSession(code: string): void {
  sessionStorage.removeItem(key(code));
}
