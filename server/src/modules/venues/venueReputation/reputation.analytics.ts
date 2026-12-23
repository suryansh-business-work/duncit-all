import { Types } from 'mongoose';
import { FEEDBACK_CATEGORIES } from './reputation.feedback';
import { REVIEW_QR_SOURCES } from './reputation.constants';
import { VenueFeedbackModel } from './venueFeedback.model';
import { VenueReviewStatModel } from './venueReviewStat.model';

/**
 * The reputation dashboard, worked out without AI: every number is a count or
 * an average of Duncit's own feedback and review-link counters.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** A category averaging under this, from at least this many ratings, is named as something to improve. */
export const WEAK_CATEGORY_BELOW = 3.5;
export const WEAK_CATEGORY_MIN_RATINGS = 3;

export const dayKey = (date: Date): string => date.toISOString().slice(0, 10);

const round1 = (value: number) => Math.round(value * 10) / 10;

interface FeedbackRow {
  overall: number;
  categories: Record<string, number>;
  tags: string[];
  created_at: Date;
  complaint: { status: string } | null;
}

/** Averages, spread, themes and weekly trend of a set of feedback. Pure, so the dashboard and its tests agree. */
export function summarizeFeedback(rows: readonly FeedbackRow[], from: Date) {
  const count = rows.length;
  const distribution = [1, 2, 3, 4, 5].map((stars) => ({ stars, count: rows.filter((row) => row.overall === stars).length }));
  const average = count ? round1(rows.reduce((sum, row) => sum + row.overall, 0) / count) : 0;
  const categories = FEEDBACK_CATEGORIES.map((category) => {
    const rated = rows.map((row) => row.categories?.[category]).filter((value): value is number => typeof value === 'number');
    return { category, average: rated.length ? round1(rated.reduce((a, b) => a + b, 0) / rated.length) : 0, count: rated.length };
  }).filter((row) => row.count > 0);
  const tagCounts = new Map<string, { positive: number; negative: number }>();
  for (const row of rows) {
    for (const tag of row.tags ?? []) {
      const entry = tagCounts.get(tag) ?? { positive: 0, negative: 0 };
      if (row.overall >= 4) entry.positive += 1;
      else if (row.overall <= 2) entry.negative += 1;
      tagCounts.set(tag, entry);
    }
  }
  const themes = (side: 'positive' | 'negative') =>
    [...tagCounts.entries()]
      .filter(([, counts]) => counts[side] > 0)
      .sort((a, b) => b[1][side] - a[1][side] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([tag, counts]) => ({ tag, count: counts[side] }));
  const weeks = new Map<number, { sum: number; count: number }>();
  for (const row of rows) {
    const week = Math.floor((row.created_at.getTime() - from.getTime()) / (7 * DAY_MS));
    const entry = weeks.get(week) ?? { sum: 0, count: 0 };
    entry.sum += row.overall;
    entry.count += 1;
    weeks.set(week, entry);
  }
  const trend = [...weeks.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([week, entry]) => ({ week_start: dayKey(new Date(from.getTime() + week * 7 * DAY_MS)), average: round1(entry.sum / entry.count), count: entry.count }));
  const complaints = { open: 0, in_progress: 0, resolved: 0 };
  for (const row of rows) {
    if (row.complaint?.status === 'OPEN') complaints.open += 1;
    else if (row.complaint?.status === 'IN_PROGRESS') complaints.in_progress += 1;
    else if (row.complaint?.status === 'RESOLVED') complaints.resolved += 1;
  }
  const improve = categories.filter((row) => row.count >= WEAK_CATEGORY_MIN_RATINGS && row.average < WEAK_CATEGORY_BELOW).map((row) => row.category);
  const positive = count ? round1((rows.filter((row) => row.overall >= 4).length / count) * 100) : 0;
  const negative = count ? round1((rows.filter((row) => row.overall <= 2).length / count) * 100) : 0;
  return {
    count,
    average,
    distribution,
    categories,
    sentiment: { positive_pct: positive, neutral_pct: count ? round1(100 - positive - negative) : 0, negative_pct: negative },
    positive_themes: themes('positive'),
    issues: themes('negative'),
    trend,
    complaints,
    improve_categories: improve,
  };
}

/** The review-link counters in a period, per source and kind. */
export async function linkStats(venueId: string, from: Date, to: Date) {
  const rows = await VenueReviewStatModel.aggregate<{ _id: { source: string; kind: string }; count: number }>([
    { $match: { venue_id: new Types.ObjectId(venueId), day: { $gte: dayKey(from), $lte: dayKey(to) } } },
    { $group: { _id: { source: '$source', kind: '$kind' }, count: { $sum: '$count' } } },
  ]);
  const of = (source: string, kind: string) => rows.find((row) => row._id.source === source && row._id.kind === kind)?.count ?? 0;
  const sources = REVIEW_QR_SOURCES.map((source) => ({
    source,
    scans: of(source, 'SCAN'),
    google_clicks: of(source, 'GOOGLE_CLICK'),
    feedback_clicks: of(source, 'FEEDBACK_CLICK'),
  }));
  const total = (key: 'scans' | 'google_clicks' | 'feedback_clicks') => sources.reduce((sum, row) => sum + row[key], 0);
  return { scans: total('scans'), google_clicks: total('google_clicks'), feedback_clicks: total('feedback_clicks'), sources };
}

export async function feedbackStats(venueId: string, from: Date, to: Date) {
  const rows = await VenueFeedbackModel.find({ venue_id: venueId, hidden: false, created_at: { $gte: from, $lte: to } })
    .select('overall categories tags created_at complaint')
    .limit(5000)
    .lean<FeedbackRow[]>();
  return summarizeFeedback(rows, from);
}

/** Count one press of a review link. One upsert on a small daily counter. */
export async function countEvent(venueId: string, source: string, kind: string, now = new Date()): Promise<void> {
  await VenueReviewStatModel.updateOne(
    { venue_id: new Types.ObjectId(venueId), day: dayKey(now), source, kind },
    { $inc: { count: 1 } },
    { upsert: true }
  );
}
