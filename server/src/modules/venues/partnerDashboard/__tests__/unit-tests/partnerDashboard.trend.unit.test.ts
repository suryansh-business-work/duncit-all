import {
  MAX_BUCKETS,
  bucketIndex,
  earningBuckets,
  earningTrend,
} from '../../partnerDashboard.trend';

const KOLKATA = 'Asia/Kolkata';
// Midnight in Kolkata is 18:30 UTC the day before.
const ist = (day: string, time = '00:00:00') => new Date(`${day}T${time}+05:30`);

describe('earningBuckets', () => {
  it('cuts a month-long range into weeks from its first day, clipping the last week', () => {
    const buckets = earningBuckets(ist('2026-11-01'), ist('2026-11-30', '23:59:59.999'), KOLKATA);
    expect(buckets.map((b) => b.unit)).toEqual(['WEEK', 'WEEK', 'WEEK', 'WEEK', 'WEEK']);
    expect(buckets[0].start.toISOString()).toBe('2026-10-31T18:30:00.000Z');
    expect(buckets[1].start.toISOString()).toBe('2026-11-07T18:30:00.000Z');
    // The fifth week runs 29–30 Nov and stops at the range's last instant.
    expect(buckets[4].start.toISOString()).toBe('2026-11-28T18:30:00.000Z');
    expect(buckets[4].end.toISOString()).toBe('2026-11-30T18:30:00.000Z');
  });

  it('uses weeks up to 62 days and calendar months beyond', () => {
    const sixtyTwo = earningBuckets(ist('2026-01-01'), ist('2026-03-03', '23:59:59'), KOLKATA);
    expect(sixtyTwo[0].unit).toBe('WEEK');
    const sixtyThree = earningBuckets(ist('2026-01-01'), ist('2026-03-04', '23:59:59'), KOLKATA);
    expect(sixtyThree.map((b) => b.unit)).toEqual(['MONTH', 'MONTH', 'MONTH']);
  });

  it('clips the first and last month to a rolling three-month range', () => {
    const buckets = earningBuckets(ist('2026-09-14'), ist('2026-12-13', '23:59:59.999'), KOLKATA);
    expect(buckets).toHaveLength(4);
    expect(buckets[0].start.toISOString()).toBe('2026-09-13T18:30:00.000Z');
    expect(buckets[0].end.toISOString()).toBe('2026-09-30T18:30:00.000Z');
    expect(buckets[1].start.toISOString()).toBe('2026-09-30T18:30:00.000Z');
    expect(buckets[3].end.toISOString()).toBe('2026-12-13T18:30:00.000Z');
  });

  it('keeps only the latest bars of a very long range', () => {
    const buckets = earningBuckets(ist('2020-01-01'), ist('2026-12-31'), KOLKATA);
    expect(buckets).toHaveLength(MAX_BUCKETS);
    expect(buckets[MAX_BUCKETS - 1].start.toISOString()).toBe('2026-11-30T18:30:00.000Z');
  });

  it('reads the app time zone when none is given', () => {
    const buckets = earningBuckets(new Date('2026-04-01T00:00:00Z'), new Date('2026-04-01T12:00:00Z'));
    expect(buckets).toHaveLength(1);
    expect(buckets[0].unit).toBe('WEEK');
  });
});

describe('bucketIndex', () => {
  const buckets = earningBuckets(ist('2026-11-01'), ist('2026-11-30', '23:59:59.999'), KOLKATA);

  it('finds the bar an instant falls in, by the zone day', () => {
    // 1 Nov 02:00 IST is still 31 Oct in UTC, but it is the first week here.
    expect(bucketIndex(buckets, '2026-10-31T20:30:00.000Z')).toBe(0);
    expect(bucketIndex(buckets, ist('2026-11-08'))).toBe(1);
    expect(bucketIndex(buckets, ist('2026-11-30', '23:00:00'))).toBe(4);
  });

  it('answers -1 outside the range and for a missing or unreadable date', () => {
    expect(bucketIndex(buckets, ist('2026-12-01', '01:00:00'))).toBe(-1);
    expect(bucketIndex(buckets, ist('2026-10-31', '23:00:00'))).toBe(-1);
    expect(bucketIndex(buckets, null)).toBe(-1);
    expect(bucketIndex(buckets, undefined)).toBe(-1);
    expect(bucketIndex(buckets, 'not a date')).toBe(-1);
  });
});

describe('earningTrend', () => {
  const buckets = earningBuckets(ist('2026-11-01'), ist('2026-11-14', '23:59:59.999'), KOLKATA);

  it('sums each item into its bar, rounds to paise and leaves out-of-range items out', () => {
    const items = [
      { at: ist('2026-11-02'), earning: 100.106, pods: 1 },
      { at: ist('2026-11-03'), earning: 50, pods: 0 },
      { at: ist('2026-11-09'), earning: 25, pods: 1 },
      { at: ist('2026-12-25'), earning: 999, pods: 1 },
    ];
    expect(earningTrend(buckets, items, (item) => item)).toEqual([
      { start: '2026-10-31T18:30:00.000Z', unit: 'WEEK', earning: 150.11, pods: 1, orders: 0 },
      { start: '2026-11-07T18:30:00.000Z', unit: 'WEEK', earning: 25, pods: 1, orders: 0 },
    ]);
  });

  it('counts each order once per bar, and an item with no order as none', () => {
    const items = [
      { at: ist('2026-11-02'), earning: 10, pods: 0, order: 'A' },
      { at: ist('2026-11-03'), earning: 20, pods: 0, order: 'A' },
      { at: ist('2026-11-04'), earning: 30, pods: 0, order: 'B' },
      { at: ist('2026-11-05'), earning: 5, pods: 0, order: null },
      { at: ist('2026-11-09'), earning: 40, pods: 0, order: 'A' },
    ];
    expect(earningTrend(buckets, items, (item) => item).map((point) => point.orders)).toEqual([2, 1]);
  });

  it('returns a zero bar for every bucket when nothing falls in the range', () => {
    expect(earningTrend(buckets, [], () => ({ at: null, earning: 0, pods: 0 }))).toEqual([
      { start: '2026-10-31T18:30:00.000Z', unit: 'WEEK', earning: 0, pods: 0, orders: 0 },
      { start: '2026-11-07T18:30:00.000Z', unit: 'WEEK', earning: 0, pods: 0, orders: 0 },
    ]);
  });
});
