/**
 * How search is doing in this process since it started, for Tech > Search.
 * Counts and timings only: what people typed is never kept.
 */
const SAMPLES = 2_000;
const SLOW_MS = 200;
const RECENT_SLOW = 20;

export interface SlowSearch {
  entity: string;
  ms: number;
  at: string;
}

const fresh = () => ({
  startedAt: new Date(),
  durations: [] as number[],
  searches: 0,
  errors: 0,
  cacheHits: 0,
  zeroResults: new Map<string, number>(),
  nearMatches: 0,
  capped: 0,
  slow: [] as SlowSearch[],
  notIndexed: new Map<string, number>(),
});

let data = fresh();

const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

const top = (map: Map<string, number>) =>
  [...map].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, RECENT_SLOW);

function percentile(sorted: readonly number[], share: number): number {
  if (sorted.length === 0) return 0;
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] * 10) / 10;
}

export const searchMetrics = {
  cacheHit(): void {
    data.cacheHits += 1;
  },

  /** A search that reached OpenSearch and was answered. */
  answered(entity: string, ms: number, outcome: { found: number; near: boolean; capped: boolean }): void {
    data.searches += 1;
    data.durations.push(ms);
    if (data.durations.length > SAMPLES) data.durations.shift();
    if (outcome.found === 0) bump(data.zeroResults, entity);
    if (outcome.near) data.nearMatches += 1;
    if (outcome.capped) data.capped += 1;
    if (ms >= SLOW_MS) data.slow = [{ entity, ms: Math.round(ms), at: new Date().toISOString() }, ...data.slow].slice(0, RECENT_SLOW);
  },

  failed(): void {
    data.searches += 1;
    data.errors += 1;
  },

  /** A text search that ran in MongoDB because its field is not in the registry. */
  notIndexed(entity: string, field: string): void {
    bump(data.notIndexed, `${entity}.${field}`);
  },

  snapshot() {
    const sorted = [...data.durations].sort((a, b) => a - b);
    const minutes = Math.max((Date.now() - data.startedAt.getTime()) / 60_000, 1 / 60);
    const asked = data.searches + data.cacheHits;
    return {
      since: data.startedAt.toISOString(),
      searches: data.searches,
      per_minute: Math.round((asked / minutes) * 100) / 100,
      errors: data.errors,
      error_rate: data.searches > 0 ? data.errors / data.searches : 0,
      cache_hit_rate: asked > 0 ? data.cacheHits / asked : 0,
      near_matches: data.nearMatches,
      capped: data.capped,
      p50_ms: percentile(sorted, 0.5),
      p95_ms: percentile(sorted, 0.95),
      p99_ms: percentile(sorted, 0.99),
      zero_results: top(data.zeroResults),
      slow: data.slow,
      not_indexed: top(data.notIndexed),
    };
  },

  reset(): void {
    data = fresh();
  },
};
