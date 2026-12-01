import { noMetrics, overallOf, ranksOf, scoreSubjects, storedMetrics, subjectMetrics, type SourceFigures, type SubjectMetrics } from '../../competitor.score';
import { DEFAULT_WEIGHTS, DIMENSIONS, METRIC_KEYS, metricsOf, type Dimension, type DimensionWeights, type SourceMetrics } from '../../competitor.types';

/** The scores, worked out by rule: what is known counts by its weight, and what nobody published counts for nothing. */

const figures = (metrics: Partial<SourceMetrics>, followers_before: number | null = null): SourceFigures => ({ kind: 'INSTAGRAM', metrics: metricsOf(metrics), followers_before });
const measured = (over: Partial<SubjectMetrics>): SubjectMetrics => ({ ...noMetrics(), ...over });
const weightsOf = (over: Partial<DimensionWeights>): DimensionWeights => Object.fromEntries(DIMENSIONS.map((key) => [key, over[key] ?? 0])) as DimensionWeights;

/** One dimension's score for each of these subjects, scored together. */
const scoresOf = (key: Dimension, ...subjects: Partial<SubjectMetrics>[]): (number | null)[] =>
  scoreSubjects(subjects.map(measured), DEFAULT_WEIGHTS).map(({ dimensions }) => dimensions.find((dimension) => dimension.key === key)?.score ?? null);

describe('one subject’s accounts together', () => {
  it('is unknown throughout when there are none', () => {
    expect(Object.values(noMetrics()).every((value) => value === null)).toBe(true);
    expect(Object.values(subjectMetrics([figures({})])).every((value) => value === null)).toBe(true);
  });

  it('adds up what adds up, and leaves what one account does not publish out', () => {
    const all = subjectMetrics([
      figures({ followers: 1000, posts_per_week: 2, formats: 2, rating_count: 10, members: 50, messages_per_week: 4, web_score: 40, days_since_last_post: 9 }),
      figures({ followers: 500, posts_per_week: 1.5, formats: 1, rating_count: 5, members: 25, messages_per_week: 1, web_score: 75, days_since_last_post: 2 }),
      figures({}),
    ]);
    expect(all).toMatchObject({ followers: 1500, posts_per_week: 3.5, formats: 3, rating_count: 15, members: 75, messages_per_week: 5 });
    expect(all).toMatchObject({ web_score: 75, days_since_last_post: 2 });
  });

  it('keeps a real zero as zero', () => {
    expect(subjectMetrics([figures({ followers: 0, posts_per_week: 0 })])).toMatchObject({ followers: 0, posts_per_week: 0 });
  });

  it('averages rates by what stands behind them', () => {
    const all = subjectMetrics([
      figures({ followers: 9000, engagement_rate_pct: 1, avg_views: 100, rating: 4, rating_count: 90, video_share_pct: 100, posts_30d: 3 }),
      figures({ followers: 1000, engagement_rate_pct: 5, avg_views: 1100, rating: 5, rating_count: 10, video_share_pct: 0, posts_30d: 1 }),
    ]);
    expect(all).toMatchObject({ engagement_rate_pct: 1.4, avg_views: 200, rating: 4.1, video_share_pct: 75 });
  });

  it('averages plainly when nothing stands behind them', () => {
    expect(subjectMetrics([figures({ rating: 4 }), figures({ rating: 5 })]).rating).toBe(4.5);
    expect(subjectMetrics([figures({ rating: 4, rating_count: 0 }), figures({ rating: 3, rating_count: 0 })]).rating).toBe(3.5);
    expect(subjectMetrics([figures({ rating: 4, rating_count: 30 }), figures({ rating: 1 })]).rating).toBe(4);
  });
});

describe('growth', () => {
  it('is over the accounts read both now and a month ago, so a new account is not growth', () => {
    expect(subjectMetrics([figures({ followers: 1100 }, 1000), figures({ followers: 5000 })]).followers_change_pct).toBe(10);
    expect(subjectMetrics([figures({ followers: 1100 }, 1000), figures({ followers: 900 }, 1000)]).followers_change_pct).toBe(0);
    expect(subjectMetrics([figures({ followers: 987 }, 1000)]).followers_change_pct).toBe(-1.3);
  });

  it('is unknown without both readings, or from nothing', () => {
    expect(subjectMetrics([figures({ followers: 1100 })]).followers_change_pct).toBeNull();
    expect(subjectMetrics([figures({}, 1000)]).followers_change_pct).toBeNull();
    expect(subjectMetrics([figures({ followers: 50 }, 0)]).followers_change_pct).toBeNull();
  });
});

describe('each dimension', () => {
  it('REACH is on a log scale against the biggest of the business', () => {
    expect(scoresOf('REACH', { followers: 100_000 }, { followers: 1000 }, { followers: 0 }, {})).toEqual([100, 60, 0, null]);
  });

  it('REACH is 0 for everybody when the biggest has none', () => {
    expect(scoresOf('REACH', { followers: 0 }, {})).toEqual([0, null]);
  });

  it('ENGAGEMENT rises fast and levels off', () => {
    expect(scoresOf('ENGAGEMENT', { engagement_rate_pct: 0 }, { engagement_rate_pct: 2.5 }, { engagement_rate_pct: 6 }, { engagement_rate_pct: 80 }, {})).toEqual([0, 63, 91, 100, null]);
  });

  it('ACTIVITY is posts a week and how recent the last one is', () => {
    expect(scoresOf('ACTIVITY', { posts_per_week: 7, days_since_last_post: 0 }, { posts_per_week: 14, days_since_last_post: 60 }, { posts_per_week: 3.5 }, { days_since_last_post: 15 }, {})).toEqual([100, 70, 50, 50, null]);
  });

  it('GROWTH is 50 for no change and stays within 0 and 100', () => {
    expect(scoresOf('GROWTH', { followers_change_pct: 0 }, { followers_change_pct: 5 }, { followers_change_pct: -2 }, { followers_change_pct: 40 }, { followers_change_pct: -40 }, {})).toEqual([50, 100, 30, 100, 0, null]);
  });

  it('CONTENT is the formats used and the views against the best of the business', () => {
    expect(scoresOf('CONTENT', { formats: 4, avg_views: 999 }, { formats: 2 }, { avg_views: 0 }, { formats: 9 }, {})).toEqual([100, 50, 0, 100, null]);
  });

  it('WEB is the checks that pass', () => {
    expect(scoresOf('WEB', { web_score: 83 }, {})).toEqual([83, null]);
  });

  it('REPUTATION is pulled towards four stars while few people rated', () => {
    expect(scoresOf('REPUTATION', { rating: 5, rating_count: 10_000 }, { rating: 5, rating_count: 1 }, { rating: 1, rating_count: 10_000 }, { rating: 4 }, {})).toEqual([100, 76, 0, 75, null]);
  });

  it('COMMUNITY is members and what is written, against the biggest', () => {
    expect(scoresOf('COMMUNITY', { members: 99, messages_per_week: 9 }, { members: 9 }, {})).toEqual([100, 50, null]);
  });
});

describe('the overall', () => {
  const dimensions = (...list: [Dimension, number | null, number][]) => list.map(([key, score, weight]) => ({ key, score, weight }));

  it('is the known dimensions by their weight, the unknown ones carried by the others', () => {
    expect(overallOf(dimensions(['REACH', 80, 30], ['WEB', 20, 10], ['GROWTH', null, 60]))).toEqual({ overall: 65, coverage_pct: 40 });
  });

  it('is unknown when nothing that counts was measured', () => {
    expect(overallOf(dimensions(['REACH', null, 30], ['WEB', null, 10]))).toEqual({ overall: null, coverage_pct: 0 });
    expect(overallOf(dimensions(['REACH', 90, 0], ['WEB', null, 10]))).toEqual({ overall: null, coverage_pct: 0 });
    expect(overallOf([])).toEqual({ overall: null, coverage_pct: 0 });
  });

  it('is a real zero when what was measured is zero', () => {
    expect(overallOf(dimensions(['REACH', 0, 10], ['WEB', null, 10]))).toEqual({ overall: 0, coverage_pct: 50 });
  });

  it('follows the weights of the business', () => {
    const subject = measured({ web_score: 90, engagement_rate_pct: 0 });
    const [byDefault] = scoreSubjects([subject], DEFAULT_WEIGHTS);
    const [onlyWeb] = scoreSubjects([subject], weightsOf({ WEB: 5 }));
    expect(byDefault).toMatchObject({ overall: 30, coverage_pct: 30 });
    expect(onlyWeb).toMatchObject({ overall: 90, coverage_pct: 100 });
    expect(byDefault?.dimensions.map(({ key }) => key)).toEqual([...DIMENSIONS]);
  });

  it('is unknown for a subject nothing is known about, and for no subjects there are no scores', () => {
    expect(scoreSubjects([noMetrics()], DEFAULT_WEIGHTS)[0]).toMatchObject({ overall: null, coverage_pct: 0 });
    expect(scoreSubjects([], DEFAULT_WEIGHTS)).toEqual([]);
  });
});

describe('the ranks', () => {
  it('are shared by equal scores, skip after a tie, and leave out who has no score', () => {
    expect(ranksOf([70, 90, null, 70, 10])).toEqual([2, 1, null, 2, 4]);
    expect(ranksOf([0, null])).toEqual([1, null]);
    expect(ranksOf([])).toEqual([]);
  });
});

describe('a stored row', () => {
  it('has every figure, the missing ones unknown', () => {
    expect(Object.keys(storedMetrics({ followers: 5, stray: 1 }))).toEqual([...METRIC_KEYS]);
    expect(storedMetrics({ followers: 5 }).followers).toBe(5);
    expect(storedMetrics(null).followers).toBeNull();
    expect(storedMetrics(undefined)).toEqual(metricsOf());
  });
});
