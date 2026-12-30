import { searchMetrics } from '../../search.metrics';

beforeEach(() => searchMetrics.reset());
const found = { found: 3, near: false, capped: false };

describe('searchMetrics', () => {
  it('starts at zero', () => {
    expect(searchMetrics.snapshot()).toMatchObject({ searches: 0, error_rate: 0, cache_hit_rate: 0, p50_ms: 0, p99_ms: 0, slow: [] });
  });

  it('counts answers, failures and cache hits', () => {
    for (let ms = 1; ms <= 100; ms += 1) searchMetrics.answered('Club', ms, found);
    searchMetrics.answered('Club', 5, { found: 0, near: false, capped: false });
    searchMetrics.answered('Pod', 5, { found: 0, near: false, capped: false });
    searchMetrics.answered('Pod', 5, { found: 0, near: false, capped: false });
    searchMetrics.answered('Club', 5, { found: 50_000, near: true, capped: true });
    searchMetrics.failed();
    searchMetrics.cacheHit();
    const now = searchMetrics.snapshot();
    expect(now).toMatchObject({ searches: 105, errors: 1, near_matches: 1, capped: 1, p95_ms: 95, p99_ms: 99 });
    expect(now.error_rate).toBeCloseTo(1 / 105);
    expect(now.cache_hit_rate).toBeCloseTo(1 / 106);
    expect(now.zero_results).toEqual([{ name: 'Pod', count: 2 }, { name: 'Club', count: 1 }]);
    expect(now.per_minute).toBeGreaterThan(0);
  });

  it('keeps the latest slow searches and a bounded number of timings', () => {
    for (let i = 0; i < 25; i += 1) searchMetrics.answered('MediaFile', 200 + i, found);
    for (let i = 0; i < 2_000; i += 1) searchMetrics.answered('Club', 1, found);
    const now = searchMetrics.snapshot();
    expect(now.slow).toHaveLength(20);
    expect(now.slow[0]).toMatchObject({ entity: 'MediaFile', ms: 224 });
    expect(now.p99_ms).toBe(1);
  });
});
