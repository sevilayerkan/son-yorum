import { createHash, timingSafeEqual } from 'node:crypto';

/** SHA-256 compare. The raw admin token is not stored beside the request. */
export function sameSecret(left: string, right: string): boolean {
  const actual = createHash('sha256').update(left).digest();
  const expected = createHash('sha256').update(right).digest();
  return timingSafeEqual(actual, expected);
}

export function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
