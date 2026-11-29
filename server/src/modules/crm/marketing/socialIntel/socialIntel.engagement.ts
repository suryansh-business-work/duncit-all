import type { ConsistencyLabel, EngagementAnomaly, EngagementMetrics, IntelMedia } from './socialIntel.types';

/**
 * Engagement from the recent media Meta returned. Averages and medians are
 * over the posts whose counts Meta sent — a post with hidden likes is left
 * out, not counted as zero — and every figure is null when nothing backs it.
 *
 * The anomalies are reasons for a person to look, not verdicts: likes and
 * comments existing is never proof that engagement is genuine.
 */

export interface EngagementOptions {
  now: Date;
  followers: number | null;
  media_count: number | null;
  /** An engagement rate above this percentage is flagged for a person to look at. */
  anomaly_rate_pct: number;
}

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;
const RECENT_DAYS = 30;
const QUARTER_DAYS = 90;
/** Fewer posts than this in 90 days (when the sample covers them) is SPARSE. */
const SPARSE_POSTS = 4;
/** Gaps whose spread (coefficient of variation) is at most this are REGULAR. */
const REGULAR_CV = 1;
const COMMENT_HEAVY_RATIO = 0.5;
const COMMENT_HEAVY_MIN_LIKES = 5;
const SPIKE_FACTOR = 10;
const SPIKE_MIN_POSTS = 5;
const HIDDEN_SHARE = 0.5;

const round2 = (value: number) => Math.round(value * 100) / 100;

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return round2(values.reduce((sum, v) => sum + v, 0) / values.length);
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? round2(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2) : (sorted[mid] ?? null);
}

const known = (values: ReadonlyArray<number | null>): number[] => values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

/** Post times, newest first, ignoring posts without a readable time. */
function datedTimes(media: readonly IntelMedia[]): number[] {
  return media
    .map((m) => (m.timestamp ? new Date(m.timestamp).getTime() : Number.NaN))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => b - a);
}

function consistencyOf(times: readonly number[], postsLast90: number, covers90: boolean): ConsistencyLabel {
  if (covers90 && postsLast90 < SPARSE_POSTS) return 'SPARSE';
  if (times.length < 3) return 'UNKNOWN';
  const gaps = times.slice(1).map((t, i) => ((times[i] ?? t) - t) / DAY_MS);
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  if (mean <= 0) return 'REGULAR';
  const sd = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length);
  return sd / mean <= REGULAR_CV ? 'REGULAR' : 'IRREGULAR';
}

interface AnomalyInput {
  sample: number;
  likes: number[];
  avgLikes: number | null;
  avgComments: number | null;
  medianLikes: number | null;
  rate: number | null;
  anomalyRate: number;
}

function anomaliesOf(input: AnomalyInput): EngagementAnomaly[] {
  const found: EngagementAnomaly[] = [];
  if (input.sample > 0 && input.likes.length < input.sample * HIDDEN_SHARE) found.push('LIKES_HIDDEN');
  if (input.rate !== null && input.rate > input.anomalyRate) found.push('HIGH_RATE');
  if (input.avgLikes !== null && input.avgComments !== null && input.avgLikes >= COMMENT_HEAVY_MIN_LIKES && input.avgComments > input.avgLikes * COMMENT_HEAVY_RATIO) {
    found.push('COMMENT_HEAVY');
  }
  const top = input.likes.length > 0 ? Math.max(...input.likes) : 0;
  if (input.likes.length >= SPIKE_MIN_POSTS && input.medianLikes !== null && input.medianLikes >= 1 && top > input.medianLikes * SPIKE_FACTOR) {
    found.push('LIKE_SPIKE');
  }
  return found;
}

export function engagementMetrics(media: readonly IntelMedia[], options: EngagementOptions): EngagementMetrics {
  const likes = known(media.map((m) => m.like_count));
  const comments = known(media.map((m) => m.comments_count));
  const avgLikes = average(likes);
  const avgComments = average(comments);
  const medianLikes = median(likes);
  const followers = options.followers;
  const rate = followers && followers > 0 && avgLikes !== null && avgComments !== null ? round2(((avgLikes + avgComments) / followers) * 100) : null;
  const now = options.now.getTime();
  const times = datedTimes(media);
  const within = (days: number) => times.filter((t) => now - t <= days * DAY_MS).length;
  const oldest = times.at(-1);
  const newest = times[0];
  const holdsEverything = options.media_count !== null && media.length >= options.media_count;
  const covers90 = holdsEverything || (oldest !== undefined && now - oldest > QUARTER_DAYS * DAY_MS);
  const postsLast90 = within(QUARTER_DAYS);
  const spanDays = newest !== undefined && oldest !== undefined ? (newest - oldest) / DAY_MS : 0;
  return {
    sample_size: media.length,
    with_likes: likes.length,
    with_comments: comments.length,
    avg_likes: avgLikes,
    avg_comments: avgComments,
    median_likes: medianLikes,
    median_comments: median(comments),
    engagement_rate_pct: rate,
    posts_last_30_days: within(RECENT_DAYS),
    posts_last_90_days: postsLast90,
    posts_per_week: times.length >= 2 && spanDays > 0 ? round2((times.length / spanDays) * WEEK_DAYS) : null,
    days_since_last_post: newest === undefined ? null : Math.max(0, Math.floor((now - newest) / DAY_MS)),
    covers_90_days: covers90,
    consistency: consistencyOf(times, postsLast90, covers90),
    anomalies: anomaliesOf({ sample: media.length, likes, avgLikes, avgComments, medianLikes, rate, anomalyRate: options.anomaly_rate_pct }),
  };
}
