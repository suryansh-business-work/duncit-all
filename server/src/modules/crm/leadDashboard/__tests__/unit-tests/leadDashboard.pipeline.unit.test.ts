import { MAX_POINTS, bucketFor, endOfToday, periodKeys } from '../../leadDashboard.pipeline';

/** The Leads Dashboard's trend periods, read in the admin's time zone. */

const ZONE = 'Asia/Kolkata';
const at = (iso: string) => new Date(iso);

describe('bucketFor', () => {
  it('draws a point per day up to two months, per week up to two years, then per month', () => {
    expect(bucketFor(at('2026-10-01T00:00:00Z'), at('2026-12-02T00:00:00Z'))).toBe('DAY');
    expect(bucketFor(at('2026-10-01T00:00:00Z'), at('2026-12-03T00:00:00Z'))).toBe('WEEK');
    expect(bucketFor(at('2024-12-01T00:00:00Z'), at('2026-12-01T00:00:00Z'))).toBe('WEEK');
    expect(bucketFor(at('2024-11-01T00:00:00Z'), at('2026-12-01T00:00:00Z'))).toBe('MONTH');
  });
});

describe('periodKeys', () => {
  it('names each day by its date in the zone, both ends included', () => {
    // 20:00 UTC on the 1st is already the 2nd in India.
    expect(periodKeys(at('2026-12-01T20:00:00Z'), at('2026-12-04T05:00:00Z'), 'DAY', ZONE)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04']);
  });

  it('starts weeks on Monday', () => {
    expect(periodKeys(at('2026-12-02T06:00:00Z'), at('2026-12-15T06:00:00Z'), 'WEEK', ZONE)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
  });

  it('starts months on the first', () => {
    expect(periodKeys(at('2026-10-15T06:00:00Z'), at('2026-12-15T06:00:00Z'), 'MONTH', ZONE)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  });

  it('never draws more than the cap', () => {
    expect(periodKeys(at('2000-01-01T00:00:00Z'), at('2026-12-01T00:00:00Z'), 'DAY', ZONE)).toHaveLength(MAX_POINTS);
  });
});

describe('endOfToday', () => {
  it('is the next midnight in the zone', () => {
    expect(endOfToday(at('2026-12-05T10:00:00Z'), ZONE).toISOString()).toBe('2026-12-05T18:30:00.000Z');
    expect(endOfToday(at('2026-12-05T19:00:00Z'), ZONE).toISOString()).toBe('2026-12-06T18:30:00.000Z');
  });
});
