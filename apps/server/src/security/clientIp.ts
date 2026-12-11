import { isIP, BlockList } from 'node:net';

const lists = new Map<string, BlockList>();

/** Canonical IPv4, or null when the text is not a dotted address without leading zeros. */
function canonicalIpv4(value: string): string | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const numbers: number[] = [];
  for (const part of parts) {
    if (!/^[0-9]{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const number = Number(part);
    if (number > 255) return null;
    numbers.push(number);
  }
  return numbers.join('.');
}

/** Turns a trailing dotted quad into two hex groups so the rest can expand. */
function embedIpv4Tail(value: string): string | null {
  const lastColon = value.lastIndexOf(':');
  if (lastColon === -1) return value;
  const tail = value.slice(lastColon + 1);
  if (!tail.includes('.')) return value;
  const dotted = canonicalIpv4(tail);
  if (dotted === null) return null;
  const parts = dotted.split('.').map((part) => Number(part));
  const high = (((parts[0] ?? 0) << 8) | (parts[1] ?? 0)).toString(16);
  const low = (((parts[2] ?? 0) << 8) | (parts[3] ?? 0)).toString(16);
  return `${value.slice(0, lastColon)}:${high}:${low}`;
}

/** Eight lowercase groups. `::` must replace at least one group. */
function expandIpv6(value: string): string | null {
  if (value.includes('%')) return null;
  const embedded = embedIpv4Tail(value.toLowerCase());
  if (embedded === null) return null;
  const lower = embedded;
  const halves = lower.split('::');
  if (halves.length > 2) return null;
  const parseSide = (side: string): string[] | null => {
    if (side === '') return [];
    const parts = side.split(':');
    if (parts.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
    return parts;
  };
  const left = parseSide(halves[0] ?? '');
  if (left === null) return null;
  if (halves.length === 1) {
    if (left.length !== 8) return null;
    return left.map((part) => part.padStart(4, '0')).join(':');
  }
  const right = parseSide(halves[1] ?? '');
  if (right === null) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...Array<string>(missing).fill('0'), ...right]
    .map((part) => part.padStart(4, '0'))
    .join(':');
}

/** IPv4, or an IPv4-mapped IPv6 address, both returned as dotted IPv4. */
function mappedIpv4(expanded: string): string | null {
  const groups = expanded.split(':');
  if (groups.length !== 8) return null;
  if (groups.slice(0, 5).some((group) => group !== '0000')) return null;
  if (groups[5] !== 'ffff') return null;
  const high = Number.parseInt(groups[6] ?? '', 16);
  const low = Number.parseInt(groups[7] ?? '', 16);
  if (!Number.isInteger(high) || !Number.isInteger(low)) return null;
  return `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
}

export function canonicalIp(value: string): string | null {
  let text = value.trim();
  if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);
  if (text === '' || text.includes('%')) return null;
  const dotted = canonicalIpv4(text);
  if (dotted !== null) return dotted;
  if (isIP(text) !== 6) return null;
  const expanded = expandIpv6(text);
  if (expanded === null) return null;
  return mappedIpv4(expanded) ?? expanded;
}

function addressType(ip: string): 'ipv4' | 'ipv6' {
  return ip.includes(':') ? 'ipv6' : 'ipv4';
}

/** Throws when an entry is not an IP or a CIDR. The caller rejects the process config. */
export function compileTrustedProxies(entries: readonly string[]): BlockList {
  const list = new BlockList();
  for (const entry of entries) {
    const slash = entry.lastIndexOf('/');
    if (slash === -1) {
      const ip = canonicalIp(entry);
      if (ip === null) throw new Error(`Invalid TRUSTED_PROXIES entry: ${entry}`);
      list.addAddress(ip, addressType(ip));
      continue;
    }
    const ip = canonicalIp(entry.slice(0, slash));
    const prefix = Number(entry.slice(slash + 1));
    if (ip === null || !Number.isInteger(prefix)) {
      throw new Error(`Invalid TRUSTED_PROXIES entry: ${entry}`);
    }
    const type = addressType(ip);
    const max = type === 'ipv4' ? 32 : 128;
    if (prefix < 0 || prefix > max) throw new Error(`Invalid TRUSTED_PROXIES entry: ${entry}`);
    list.addSubnet(ip, prefix, type);
  }
  return list;
}

function trustedList(entries: readonly string[]): BlockList {
  const key = entries.join(',');
  const cached = lists.get(key);
  if (cached !== undefined) return cached;
  const compiled = compileTrustedProxies(entries);
  lists.set(key, compiled);
  return compiled;
}

function isTrusted(ip: string, trusted: BlockList): boolean {
  return trusted.check(ip, addressType(ip));
}

/**
 * Client address for rate limits. Forwarded hops are read only when the TCP peer is an
 * explicitly trusted proxy. The rightmost untrusted hop is the client the proxy saw;
 * a value the browser prepends is ignored. An untrusted peer never consults the header.
 */
export function resolveClientIp(
  peer: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustedProxies: readonly string[],
): string {
  const normalizedPeer = canonicalIp(peer ?? '') ?? 'unknown';
  const trusted = trustedList(trustedProxies);
  if (normalizedPeer === 'unknown' || !isTrusted(normalizedPeer, trusted)) return normalizedPeer;
  const raw = Array.isArray(forwardedFor) ? forwardedFor.join(',') : (forwardedFor ?? '');
  const hops: string[] = [];
  for (const part of raw.split(',')) {
    const hop = canonicalIp(part.trim());
    if (hop !== null) hops.push(hop);
  }
  for (let index = hops.length - 1; index >= 0; index -= 1) {
    const hop = hops[index];
    if (hop !== undefined && !isTrusted(hop, trusted)) return hop;
  }
  return normalizedPeer;
}
