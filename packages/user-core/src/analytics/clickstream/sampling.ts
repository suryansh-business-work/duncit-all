/**
 * Session sampling, decided the same way on the device and on the server: a
 * session is in the sample when the FNV-1a hash of its id, as a fraction of
 * 2^32, is below the rate. Deterministic, so a whole session is in or out.
 *
 * The same function lives in server/src/modules/platform/analytics/clickstream/ingest/sampling.ts
 * (the server imports no @duncit package) — a server unit test checks both agree.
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
