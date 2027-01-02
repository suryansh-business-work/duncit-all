/** A stable pseudo-random rank for one id under one seed (FNV-1a). */
function rankOf(id: string, seed: number): number {
  let hash = (2166136261 ^ Math.floor(seed * 0xffffffff)) >>> 0;
  for (const ch of id) {
    hash = Math.imul(hash ^ Number(ch.codePointAt(0)), 16777619) >>> 0;
  }
  return hash;
}

/** How many pods the random section holds at most. */
export const RANDOM_PODS_LIMIT = 10;

/**
 * A random handful of `pods` for Home's last section. The order depends only on
 * `seed` and each pod's id, so a refetch or a re-render never reshuffles the row
 * under a reader's finger; a new seed (the next visit) gives a new mix.
 */
export function pickRandomPods<T extends { id: string }>(
  pods: readonly T[],
  seed: number,
  limit: number = RANDOM_PODS_LIMIT
): T[] {
  return pods
    .map((pod) => ({ pod, rank: rankOf(pod.id, seed) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((entry) => entry.pod);
}
