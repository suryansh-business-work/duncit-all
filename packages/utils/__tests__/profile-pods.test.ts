import { describe, expect, it } from 'vitest';

import { profilePodTimeline, seatFill } from '../src/profile-pods';

const NOW = Date.parse('2027-01-01T12:00:00Z');
const pod = (id: string, start: string | null, end?: string) => ({
  id,
  pod_date_time: start,
  pod_end_date_time: end,
});
const ids = (pods: { id: string }[]) => pods.map((p) => p.id);

describe('profilePodTimeline', () => {
  it('lists what is running or to come soonest first, and what is over latest first', () => {
    const { upcoming, past } = profilePodTimeline(
      [
        pod('later', '2027-01-09T10:00:00Z'),
        pod('old', '2026-12-01T10:00:00Z'),
        pod('undated', null),
        pod('soon', '2027-01-02T10:00:00Z'),
        pod('recent', '2026-12-30T10:00:00Z'),
        pod('live', '2027-01-01T11:00:00Z', '2027-01-01T13:00:00Z'),
      ],
      NOW,
    );
    expect(ids(upcoming)).toEqual(['live', 'soon', 'later', 'undated']);
    expect(ids(past)).toEqual(['recent', 'old']);
  });

  it('reads the clock when no time is given', () => {
    const { upcoming, past } = profilePodTimeline([pod('long-gone', '2000-01-01T00:00:00Z')]);
    expect(upcoming).toEqual([]);
    expect(ids(past)).toEqual(['long-gone']);
  });
});

describe('seatFill', () => {
  it('fills by the seats taken, never past full', () => {
    expect(seatFill(3, 12)).toBe(0.25);
    expect(seatFill(14, 12)).toBe(1);
  });

  it('is empty when the pod has no seat limit', () => {
    expect(seatFill(5, 0)).toBe(0);
  });
});
