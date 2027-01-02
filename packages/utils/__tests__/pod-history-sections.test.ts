import { describe, expect, it } from 'vitest';

import {
  daysUntil,
  inPodHistoryTab,
  podHistoryBucket,
  podHistoryTabCounts,
  sectionPodHistory,
} from '../src/pod-history-sections';

const NOW = new Date(2027, 0, 2, 12, 0);
const booking = (id: string, date: Date | null, status = 'JOINED') => ({
  id,
  status,
  pod: date ? { pod_date_time: date.toISOString() } : null,
});

const soon = booking('soon', new Date(2027, 0, 3, 17, 0));
const later = booking('later', new Date(2027, 0, 9, 17, 0));
const visited = booking('visited', new Date(2026, 11, 26, 19, 0));
const older = booking('older', new Date(2026, 11, 18, 19, 0), 'BACKED_OUT');
const leaving = booking('leaving', new Date(2026, 10, 2, 19, 0), 'BACKOUT_IN_PROCESS');
const undated = booking('undated', null, 'BACKED_OUT');
const all = [later, older, soon, undated, visited, leaving];

describe('the tabs over Pod History', () => {
  it('puts a booking under upcoming, visited or backed out', () => {
    expect(podHistoryBucket(soon, NOW)).toBe('UPCOMING');
    expect(podHistoryBucket(visited, NOW)).toBe('VISITED');
    expect(podHistoryBucket(older, NOW)).toBe('BACKED_OUT');
    expect(podHistoryBucket(leaving, NOW)).toBe('BACKED_OUT');
  });

  it('counts every tab, with all of them under All', () => {
    expect(podHistoryTabCounts(all, NOW)).toEqual({ ALL: 6, UPCOMING: 2, VISITED: 1, BACKED_OUT: 3 });
    expect(all.filter((item) => inPodHistoryTab(item, 'ALL', NOW))).toHaveLength(6);
    expect(all.filter((item) => inPodHistoryTab(item, 'VISITED', NOW))).toEqual([visited]);
  });
});

describe('the sections of Pod History', () => {
  it('leads with the soonest pod, then the later ones, then the past by month', () => {
    const { next, upcoming, months } = sectionPodHistory(all, NOW);
    expect(next).toBe(soon);
    expect(upcoming).toEqual([later]);
    expect(months.map((month) => [month.key, month.items.map((item) => item.id)])).toEqual([
      ['2026-12', ['visited', 'older']],
      ['2026-11', ['leaving']],
      ['', ['undated']],
    ]);
    expect(months[0].date).toBe(visited.pod?.pod_date_time);
    expect(months[2].date).toBe('');
  });

  it('has no next pod when nothing is ahead', () => {
    expect(sectionPodHistory([visited], NOW)).toMatchObject({ next: null, upcoming: [] });
  });
});

describe('a booking whose pod has no date', () => {
  const dateless = booking('dateless', null);

  it('is listed after the dated ones and never counted down to', () => {
    const { next, upcoming } = sectionPodHistory([dateless, later, soon], NOW);
    expect(next).toBe(soon);
    expect(upcoming).toEqual([later, dateless]);
  });

  it('is not the next pod even when it is the only one ahead', () => {
    expect(sectionPodHistory([dateless], NOW)).toMatchObject({ next: null, upcoming: [dateless] });
  });
});

describe('the clock', () => {
  it('defaults to now', () => {
    const past = booking('past', new Date(2000, 0, 1));
    const ahead = booking('ahead', new Date(2999, 0, 1));
    expect(podHistoryBucket(past)).toBe('VISITED');
    expect(inPodHistoryTab(ahead, 'UPCOMING')).toBe(true);
    expect(podHistoryTabCounts([past, ahead])).toEqual({ ALL: 2, UPCOMING: 1, VISITED: 1, BACKED_OUT: 0 });
    expect(sectionPodHistory([past, ahead]).next).toBe(ahead);
    expect(daysUntil(new Date().toISOString())).toBe(0);
  });
});

describe('daysUntil', () => {
  it('counts calendar days, not hours', () => {
    expect(daysUntil(new Date(2027, 0, 2, 23, 0).toISOString(), NOW)).toBe(0);
    expect(daysUntil(new Date(2027, 0, 3, 0, 30).toISOString(), NOW)).toBe(1);
    expect(daysUntil(new Date(2027, 0, 4, 9, 0).toISOString(), NOW)).toBe(2);
  });
});
