import type { BotRng } from './rng.js';

/** Fixed pool. A match takes as many unique names as it needs, skipping the human. */
export const BOT_NICKNAMES = [
  'Ada',
  'Bora',
  'Cem',
  'Deniz',
  'Ece',
  'Ferhat',
  'Gül',
  'Hakan',
  'Işıl',
  'Jale',
  'Kerem',
  'Lale',
  'Mert',
  'Naz',
  'Okan',
  'Pelin',
  'Rüzgar',
  'Selin',
  'Tarık',
  'Umut',
  'Vildan',
  'Yağmur',
  'Zeynep',
  'Arda',
  'Burcu',
  'Canan',
  'Doruk',
  'Emre',
  'Figen',
  'Gökçe',
] as const;

function nicknameKey(nickname: string): string {
  return nickname.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
}

/** Unique Turkish-friendly nicknames that do not collide with the human. */
export function botNicknames(human: string, count: number, rng: BotRng): string[] {
  const taken = new Set([nicknameKey(human)]);
  const pool = [...BOT_NICKNAMES];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = rng.int(index + 1);
    const current = pool[index];
    const other = pool[swap];
    if (current === undefined || other === undefined) continue;
    pool[index] = other;
    pool[swap] = current;
  }
  const picked: string[] = [];
  for (const name of pool) {
    if (picked.length >= count) break;
    const key = nicknameKey(name);
    if (taken.has(key)) continue;
    taken.add(key);
    picked.push(name);
  }
  let suffix = 2;
  while (picked.length < count) {
    const name = `Bot ${String(suffix)}`;
    suffix += 1;
    const key = nicknameKey(name);
    if (taken.has(key)) continue;
    taken.add(key);
    picked.push(name);
  }
  return picked;
}
