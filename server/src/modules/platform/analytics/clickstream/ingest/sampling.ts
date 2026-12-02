/**
 * Session sampling, decided the same way on the device and on the server: a
 * session is in the sample when the FNV-1a hash of its id, as a fraction of
 * 2^32, is below the rate. Deterministic, so a session is either fully in or
 * fully out, and the server can drop what an old build should not have sent.
 *
 * The same function lives in `@duncit/user-core` (analytics/clickstream/sampling.ts);
 * server/src imports no `@duncit/*` package — keep the two in step (a unit test
 * checks both give the same answers).
 */

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const TWO_TO_32 = 0x1_0000_0000;

export function fnv1a(text: string): number {
  let hash = FNV_OFFSET;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash >>> 0;
}

export function inSample(id: string, rate: number): boolean {
  if (rate >= 1) return true;
  if (rate <= 0) return false;
  return fnv1a(id) / TWO_TO_32 < rate;
}
