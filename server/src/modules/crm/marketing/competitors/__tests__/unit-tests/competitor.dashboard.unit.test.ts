import { audienceTrend, daysOf, dimensionGaps, scoreTrend, windowDays } from '../../competitor.dashboard';
import { noMetrics } from '../../competitor.score';
import { nextSyncAt } from '../../competitor.sync';
import { weightsFor, type ScoredSubject } from '../../competitor.scoring';
import { DEFAULT_WEIGHTS, DIMENSIONS, type Dimension, type SourceOwner } from '../../competitor.types';

/** The lines and gaps the dashboard draws, the weights a score is made with, and when a source is read again. */

const DAYS = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01'];

describe('the window', () => {
  it.each([
    [undefined, 30],
    [null, 30],
    [0, 7],
    [7, 7],
    [45.9, 45],
    [500, 180],
  ])('of %s days is %i', (asked, days) => {
    expect(windowDays(asked)).toBe(days);
  });

  it('is every day to today, oldest first, in the admin’s time zone', () => {
    expect(daysOf(4, new Date('2026-11-30T20:00:00Z'))).toEqual(DAYS);
    expect(daysOf(1, new Date('2026-12-01T06:00:00Z'))).toEqual(['2026-12-01']);
  });
});

describe('the score lines', () => {
  it('are ours, the best competitor’s and their average, with gaps where nothing was scored', () => {
    const row = (day: string, owner: SourceOwner, overall: number | null) => ({ day, owner, overall });
    expect(
      scoreTrend([row('2026-11-28', 'OWN', 40), row('2026-11-28', 'COMPETITOR', 50), row('2026-11-28', 'COMPETITOR', 61), row('2026-11-30', 'COMPETITOR', null), row('2026-12-01', 'OWN', null), row('2026-12-01', 'COMPETITOR', 0)], DAYS)
    ).toEqual({ days: DAYS, own: [40, null, null, null], best: [61, null, null, 0], average: [56, null, null, 0] });
  });
});

describe('the audience lines', () => {
  const row = (source_id: string, owner: SourceOwner, day: string, followers: number | null) => ({ source_id, owner, day, followers });

  it('carry each account from its last reading to its next', () => {
    const rows = [row('a', 'COMPETITOR', '2026-11-30', 120), row('a', 'COMPETITOR', '2026-11-28', 100), row('b', 'COMPETITOR', '2026-11-29', 1000), row('own', 'OWN', '2026-11-29', 10), row('own', 'OWN', '2026-11-30', null)];
    expect(audienceTrend(rows, DAYS)).toEqual({ days: DAYS, own: [null, 10, 10, 10], competitors: [100, 1100, 1120, 1120] });
  });

  it('start with a reading from before the window, and are unknown without one', () => {
    expect(audienceTrend([row('a', 'COMPETITOR', '2026-10-01', 70)], DAYS).competitors).toEqual([70, 70, 70, 70]);
    expect(audienceTrend([], DAYS)).toEqual({ days: DAYS, own: [null, null, null, null], competitors: [null, null, null, null] });
  });

  it('do not change the rows they are given', () => {
    const rows = [row('a', 'COMPETITOR', '2026-11-30', 1), row('a', 'COMPETITOR', '2026-11-28', 2)];
    audienceTrend(rows, DAYS);
    expect(rows.map(({ day }) => day)).toEqual(['2026-11-30', '2026-11-28']);
  });
});

describe('the gap in each dimension', () => {
  const subject = (owner: SourceOwner, name: string, scores: Partial<Record<Dimension, number>>): ScoredSubject => ({
    owner,
    owner_id: name,
    name,
    rank: null,
    overall: null,
    coverage_pct: 0,
    metrics: noMetrics(),
    dimensions: DIMENSIONS.map((key) => ({ key, score: scores[key] ?? null, weight: 10 })),
  });

  it('is ours beside the average and the best, and who the best is', () => {
    const gaps = dimensionGaps([subject('OWN', 'Duncit', { REACH: 30 }), subject('COMPETITOR', 'Misfits', { REACH: 80, WEB: 50 }), subject('COMPETITOR', 'Meetup', { REACH: 41 })]);
    expect(gaps.find(({ key }) => key === 'REACH')).toEqual({ key: 'REACH', own: 30, average: 61, best: 80, best_name: 'Misfits' });
    expect(gaps.find(({ key }) => key === 'WEB')).toEqual({ key: 'WEB', own: null, average: 50, best: 50, best_name: 'Misfits' });
    expect(gaps.find(({ key }) => key === 'GROWTH')).toEqual({ key: 'GROWTH', own: null, average: null, best: null, best_name: '' });
    expect(gaps).toHaveLength(DIMENSIONS.length);
  });

  it('is empty for nobody', () => {
    expect(dimensionGaps([]).every((gap) => gap.own === null && gap.best === null && gap.best_name === '')).toBe(true);
  });
});

describe('the weights of a business', () => {
  it('are those of Settings until it has its own', () => {
    expect(weightsFor({ weights: null }, DEFAULT_WEIGHTS)).toEqual(DEFAULT_WEIGHTS);
    expect(weightsFor({ weights: undefined } as unknown as Parameters<typeof weightsFor>[0], DEFAULT_WEIGHTS)).not.toBe(DEFAULT_WEIGHTS);
  });

  it('are its own when it has them, one that is missing counting for nothing', () => {
    const own = weightsFor({ weights: { REACH: 70, WEB: 30 } } as Parameters<typeof weightsFor>[0], DEFAULT_WEIGHTS);
    expect(own).toMatchObject({ REACH: 70, WEB: 30, ENGAGEMENT: 0, GROWTH: 0 });
  });
});

describe('when a source is read again', () => {
  const NOW = new Date('2026-12-01T06:00:00Z');
  const hoursUntil = (every: number, fails: number) => (nextSyncAt(NOW, every, fails).getTime() - NOW.getTime()) / 3_600_000;

  it.each([
    [24, 0, 24],
    [24, 1, 48],
    [24, 2, 96],
    [24, 3, 168],
    [24, 50, 168],
    [6, 4, 96],
    [6, 9, 168],
    [168, 0, 168],
  ])('every %i hours after %i failures is %i hours', (every, fails, hours) => {
    expect(hoursUntil(every, fails)).toBe(hours);
  });
});
