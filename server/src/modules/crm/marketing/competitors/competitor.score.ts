import { DIMENSIONS, metricsOf, type Dimension, type DimensionWeights, type SourceKind, type SourceMetrics } from './competitor.types';

/**
 * The scores, worked out by rule from what was measured: no AI, no network, the
 * same figures always give the same score. Every dimension is 0-100 or null when
 * nothing published measures it, and a null dimension is left out of the overall
 * (the others' weights carry it), never counted as 0.
 *
 *   REACH       followers and subscribers, against the biggest in the business (log scale)
 *   ENGAGEMENT  likes and comments per follower; 2.5% is about 63, 6% about 91
 *   ACTIVITY    posts a week (7 is full marks) and how recent the last one is
 *   GROWTH      followers gained in 30 days; 0% is 50, +5% is 100
 *   CONTENT     how many formats are used, and views per post against the best in the business
 *   WEB         the website checks that pass
 *   REPUTATION  public ratings, pulled towards 4 stars when few people rated
 *   COMMUNITY   group and channel members and how much is written there, against the biggest
 */

/** Everything measured about one subject, across its sources. */
export interface SubjectMetrics {
  followers: number | null;
  followers_change_pct: number | null;
  engagement_rate_pct: number | null;
  posts_per_week: number | null;
  days_since_last_post: number | null;
  formats: number | null;
  video_share_pct: number | null;
  avg_views: number | null;
  web_score: number | null;
  rating: number | null;
  rating_count: number | null;
  members: number | null;
  messages_per_week: number | null;
}

export interface SourceFigures {
  kind: SourceKind;
  metrics: SourceMetrics;
  /** Followers about 30 days ago, when that day was read. */
  followers_before: number | null;
}

export interface DimensionScore {
  key: Dimension;
  score: number | null;
  weight: number;
}

export interface SubjectScore {
  overall: number | null;
  coverage_pct: number;
  dimensions: DimensionScore[];
}

const known = (values: readonly (number | null)[]): number[] => values.filter((value): value is number => value !== null);
const total = (values: readonly (number | null)[]): number | null => {
  const numbers = known(values);
  return numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) : null;
};
const least = (values: readonly (number | null)[]): number | null => {
  const numbers = known(values);
  return numbers.length > 0 ? Math.min(...numbers) : null;
};
const most = (values: readonly (number | null)[]): number | null => {
  const numbers = known(values);
  return numbers.length > 0 ? Math.max(...numbers) : null;
};
const round1 = (value: number): number => Math.round(value * 10) / 10;
const clamp = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

/** An average where each value counts as much as the number beside it; plain when none has one. */
function weightedAverage(pairs: readonly { value: number | null; by: number | null }[]): number | null {
  const usable = pairs.filter((pair): pair is { value: number; by: number | null } => pair.value !== null);
  if (usable.length === 0) return null;
  const sum = usable.reduce((acc, pair) => acc + (pair.by ?? 0), 0);
  if (sum <= 0) return usable.reduce((acc, pair) => acc + pair.value, 0) / usable.length;
  return usable.reduce((acc, pair) => acc + pair.value * (pair.by ?? 0), 0) / sum;
}

/** Growth over the sources read both now and 30 days ago, so a newly added account is not growth. */
function growthPct(sources: readonly SourceFigures[]): number | null {
  const both = sources.filter((source) => source.metrics.followers !== null && source.followers_before !== null);
  const before = total(both.map((source) => source.followers_before));
  const after = total(both.map((source) => source.metrics.followers));
  if (before === null || after === null || before <= 0) return null;
  return round1(((after - before) / before) * 100);
}

const pick = (sources: readonly SourceFigures[], key: keyof SourceMetrics): (number | null)[] => sources.map((source) => source.metrics[key]);

/** One subject's sources as one set of figures. */
export function subjectMetrics(sources: readonly SourceFigures[]): SubjectMetrics {
  const weighted = (key: keyof SourceMetrics, by: keyof SourceMetrics) =>
    weightedAverage(sources.map((source) => ({ value: source.metrics[key], by: source.metrics[by] })));
  const rounded = (value: number | null) => (value === null ? null : Math.round(value * 100) / 100);
  return {
    followers: total(pick(sources, 'followers')),
    followers_change_pct: growthPct(sources),
    engagement_rate_pct: rounded(weighted('engagement_rate_pct', 'followers')),
    posts_per_week: total(pick(sources, 'posts_per_week')),
    days_since_last_post: least(pick(sources, 'days_since_last_post')),
    formats: total(pick(sources, 'formats')),
    video_share_pct: rounded(weighted('video_share_pct', 'posts_30d')),
    avg_views: rounded(weighted('avg_views', 'followers')),
    web_score: most(pick(sources, 'web_score')),
    rating: rounded(weighted('rating', 'rating_count')),
    rating_count: total(pick(sources, 'rating_count')),
    members: total(pick(sources, 'members')),
    messages_per_week: total(pick(sources, 'messages_per_week')),
  };
}

export const noMetrics = (): SubjectMetrics => subjectMetrics([]);

/** Where a value stands against the biggest one, on a log scale: ten times smaller is a step down, not a tenth. */
function againstBiggest(value: number | null, biggest: number | null): number | null {
  if (value === null || biggest === null) return null;
  return biggest <= 0 ? 0 : (Math.log1p(Math.max(0, value)) / Math.log1p(biggest)) * 100;
}

const ENGAGEMENT_SCALE = 2.5;
const FULL_POSTS_PER_WEEK = 7;
const RECENT_POINTS = 30;
const STALE_DAYS = 30;
const GROWTH_POINTS_PER_PCT = 10;
const FULL_FORMATS = 4;
const PRIOR_RATING = 4;
const PRIOR_COUNT = 20;

function activity(m: SubjectMetrics): number | null {
  const rate = m.posts_per_week === null ? null : Math.min(1, m.posts_per_week / FULL_POSTS_PER_WEEK) * 100;
  const recency = m.days_since_last_post === null ? null : Math.max(0, 1 - m.days_since_last_post / STALE_DAYS) * 100;
  if (rate === null) return recency;
  return recency === null ? rate : (rate * (100 - RECENT_POINTS) + recency * RECENT_POINTS) / 100;
}

const average = (values: readonly (number | null)[]): number | null => {
  const numbers = known(values);
  return numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
};

/** 1 star is 0 and 5 stars 100, once a few dozen people have rated. */
function reputation(m: SubjectMetrics): number | null {
  if (m.rating === null) return null;
  const raters = m.rating_count ?? 0;
  const settled = (m.rating * raters + PRIOR_RATING * PRIOR_COUNT) / (raters + PRIOR_COUNT);
  return ((settled - 1) / 4) * 100;
}

interface Cohort {
  followers: number | null;
  avg_views: number | null;
  members: number | null;
  messages_per_week: number | null;
}

const RULES: Record<Dimension, (m: SubjectMetrics, cohort: Cohort) => number | null> = {
  REACH: (m, cohort) => againstBiggest(m.followers, cohort.followers),
  ENGAGEMENT: (m) => (m.engagement_rate_pct === null ? null : (1 - Math.exp(-m.engagement_rate_pct / ENGAGEMENT_SCALE)) * 100),
  ACTIVITY: activity,
  GROWTH: (m) => (m.followers_change_pct === null ? null : 50 + m.followers_change_pct * GROWTH_POINTS_PER_PCT),
  CONTENT: (m, cohort) => average([m.formats === null ? null : Math.min(1, m.formats / FULL_FORMATS) * 100, againstBiggest(m.avg_views, cohort.avg_views)]),
  WEB: (m) => m.web_score,
  REPUTATION: reputation,
  COMMUNITY: (m, cohort) => average([againstBiggest(m.members, cohort.members), againstBiggest(m.messages_per_week, cohort.messages_per_week)]),
};

/** The overall: the known dimensions, each by its weight. Null when nothing is known. */
export function overallOf(dimensions: readonly DimensionScore[]): Pick<SubjectScore, 'overall' | 'coverage_pct'> {
  const weightOf = (list: readonly DimensionScore[]) => list.reduce((sum, { weight }) => sum + weight, 0);
  const all = weightOf(dimensions);
  const measured = dimensions.filter((dimension) => dimension.score !== null && dimension.weight > 0);
  const counted = weightOf(measured);
  if (counted === 0) return { overall: null, coverage_pct: 0 };
  const points = measured.reduce((sum, { score, weight }) => sum + (score ?? 0) * weight, 0);
  return { overall: Math.round(points / counted), coverage_pct: Math.round((counted / all) * 100) };
}

/** Every subject of one business scored together, in the order given. */
export function scoreSubjects(subjects: readonly SubjectMetrics[], weights: DimensionWeights): SubjectScore[] {
  const cohort: Cohort = {
    followers: most(subjects.map((m) => m.followers)),
    avg_views: most(subjects.map((m) => m.avg_views)),
    members: most(subjects.map((m) => m.members)),
    messages_per_week: most(subjects.map((m) => m.messages_per_week)),
  };
  return subjects.map((m) => {
    const dimensions = DIMENSIONS.map((key) => {
      const score = RULES[key](m, cohort);
      return { key, score: score === null ? null : clamp(score), weight: weights[key] };
    });
    return { ...overallOf(dimensions), dimensions };
  });
}

/** 1 for the best; subjects with no score have no rank, and equal scores share one. */
export function ranksOf(scores: readonly (number | null)[]): (number | null)[] {
  return scores.map((score) => (score === null ? null : 1 + scores.filter((other) => other !== null && other > score).length));
}

/** A stored metrics object with every key there: rows written before a key existed have no value for it. */
export const storedMetrics = (raw: unknown): SourceMetrics => metricsOf((raw ?? {}) as Partial<SourceMetrics>);
