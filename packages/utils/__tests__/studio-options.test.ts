import { describe, expect, it } from 'vitest';
import { podsByPhase, VENUE_POD_PHASES, venuePodPhase } from '../src/venue-pods';

describe('venue pod phases', () => {
  it('maps the server bucket to Upcoming, Current and Past', () => {
    expect(VENUE_POD_PHASES).toEqual(['UPCOMING', 'CURRENT', 'PAST']);
    expect(venuePodPhase('UPCOMING')).toBe('UPCOMING');
    expect(venuePodPhase('ONGOING')).toBe('CURRENT');
    expect(venuePodPhase('COMPLETED')).toBe('PAST');
    // A cancelled pod is history too; its row says it was cancelled.
    expect(venuePodPhase('CANCELLED')).toBe('PAST');
  });

  it('splits rows by phase, keeping the server’s order within each', () => {
    const rows = [
      { id: 'a', bucket: 'COMPLETED' as const },
      { id: 'b', bucket: 'UPCOMING' as const },
      { id: 'c', bucket: 'ONGOING' as const },
      { id: 'd', bucket: 'UPCOMING' as const },
      { id: 'e', bucket: 'CANCELLED' as const },
    ];
    const split = podsByPhase(rows);
    expect(split.UPCOMING.map((r) => r.id)).toEqual(['b', 'd']);
    expect(split.CURRENT.map((r) => r.id)).toEqual(['c']);
    expect(split.PAST.map((r) => r.id)).toEqual(['a', 'e']);
    expect(podsByPhase([])).toEqual({ UPCOMING: [], CURRENT: [], PAST: [] });
  });
});
