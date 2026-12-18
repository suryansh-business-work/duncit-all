import { describe, expect, it } from 'vitest';
import { isVenueInsightRangeTooLong, VENUE_INSIGHT_RANGE_MAX_MS, venueFootfallHourlyBars } from '../src/venue-smart-insights';

const hour = (local_hour: number, count: number) => ({ local_hour, in: count });

describe('venue smart reports', () => {
  it('adds up the same hour across days and fills quiet hours between the first and last busy one', () => {
    expect(venueFootfallHourlyBars([hour(8, 0), hour(10, 4), hour(10, 2), hour(13, 1)])).toEqual([
      { hour: 10, value: 6 },
      { hour: 11, value: 0 },
      { hour: 12, value: 0 },
      { hour: 13, value: 1 },
    ]);
  });

  it('draws no bars when nobody came in', () => {
    expect(venueFootfallHourlyBars([hour(9, 0)])).toEqual([]);
    expect(venueFootfallHourlyBars([])).toEqual([]);
  });

  it('allows 92 days and no more', () => {
    const from = '2026-01-01T00:00:00.000Z';
    const to = (ms: number) => new Date(Date.parse(from) + ms).toISOString();
    expect(VENUE_INSIGHT_RANGE_MAX_MS).toBe(92 * 86_400_000);
    expect(isVenueInsightRangeTooLong({ from, to: to(VENUE_INSIGHT_RANGE_MAX_MS) })).toBe(false);
    expect(isVenueInsightRangeTooLong({ from, to: to(VENUE_INSIGHT_RANGE_MAX_MS + 1) })).toBe(true);
  });
});
