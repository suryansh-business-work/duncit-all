/**
 * 32-bit FNV-1a hash of a string's UTF-16 code units. Used for hashing search
 * tokens into a fixed space (intel sparse vectors) and for deterministic
 * clickstream session sampling. The sampling must match the device's copy in
 * `@duncit/user-core` (analytics/clickstream/sampling.ts).
 */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}
