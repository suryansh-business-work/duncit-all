import { withTransaction } from '@utils/mongoTransaction';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { outcomeOccurrences } from '../../product/product.outcomes';
import { productRetention } from '../../product/product.retention';
import { clickstreamScope, identityExpr, namesOfCategory } from '../analytics/clickstreamFilter';
import { aggregateHeatmapDay, dayRange } from '../heatmap/clickstreamHeatmap.aggregate';
import { HeatmapCellModel } from '../heatmap/clickstreamHeatmap.model';
import { behaviourInsights } from '../intelligence/clickstreamInsights';
import { ConversionDailyModel, DailySummaryModel, InsightSnapshotModel } from './clickstreamAggregates.model';
import { emptyResult, type JobContext, type JobResult } from './clickstreamJobs.types';

/** The aggregation jobs: rollups that let reports outlive the raw events they came from. */

const DAY_MS = 24 * 3_600_000;
const ymd = (at: Date) => at.toISOString().slice(0, 10);

/** Yesterday and today (UTC): rerunning today keeps it fresh, yesterday catches events that arrived late. */
const recentDays = (now: Date) => [ymd(new Date(now.getTime() - DAY_MS)), ymd(now)];

export async function heatmapAggregation(ctx: JobContext): Promise<JobResult> {
  const result = emptyResult();
  const days = [];
  for (const date of recentDays(ctx.now)) {
    if (ctx.dryRun) continue;
    const done = await aggregateHeatmapDay(date);
    result.processed += done.cells + done.scroll_bands;
    days.push(done);
  }
  result.details = { days };
  return result;
}

async function summaryOf(date: string) {
  const { from, to } = dayRange(date);
  const match = { occurred_at: { $gte: from, $lt: to } };
  const frustration = namesOfCategory('FRUSTRATION');
  const errors = ['render_error', 'app_crash', 'network_failure', 'app_not_responding'];
  const [events, sessions] = await Promise.all([
    AppEventModel.aggregate<{ _id: string; events: number; users: number; screen_views: number; clicks: number; frustration: number; errors: number }>([
      { $match: match },
      {
        $group: {
          _id: { platform: '$platform', who: identityExpr },
          events: { $sum: 1 },
          screen_views: { $sum: { $cond: [{ $eq: ['$event_name', 'screen_view'] }, 1, 0] } },
          clicks: { $sum: { $cond: [{ $eq: ['$event_name', 'element_click'] }, 1, 0] } },
          frustration: { $sum: { $cond: [{ $in: ['$event_name', frustration] }, 1, 0] } },
          errors: { $sum: { $cond: [{ $in: ['$event_name', errors] }, 1, 0] } },
        },
      },
      {
        $group: {
          _id: '$_id.platform', events: { $sum: '$events' }, users: { $sum: 1 }, screen_views: { $sum: '$screen_views' },
          clicks: { $sum: '$clicks' }, frustration: { $sum: '$frustration' }, errors: { $sum: '$errors' },
        },
      },
    ]).allowDiskUse(true),
    AppSessionModel.aggregate<{ _id: string; sessions: number; avg: number }>([
      { $match: { started_at: { $gte: from, $lt: to } } },
      { $group: { _id: '$platform', sessions: { $sum: 1 }, avg: { $avg: '$duration_ms' } } },
    ]),
  ]);
  return events.map((row) => {
    const session = sessions.find((item) => item._id === row._id);
    return { date, platform: row._id || 'unknown', events: row.events, users: row.users, sessions: session?.sessions ?? 0, screen_views: row.screen_views, clicks: row.clicks, frustration: row.frustration, error_events: row.errors, avg_session_ms: Math.round(session?.avg ?? 0) };
  });
}

export async function analyticsAggregation(ctx: JobContext): Promise<JobResult> {
  const result = emptyResult();
  for (const date of recentDays(ctx.now)) {
    const rows = await summaryOf(date);
    result.processed += rows.length;
    if (ctx.dryRun) continue;
    await withTransaction(async (session) => {
      await DailySummaryModel.deleteMany({ date }, { session });
      if (rows.length > 0) await DailySummaryModel.insertMany(rows, { session });
    });
  }
  return result;
}

/** The booking funnel of each recent day: device steps, and the server's joins and payments. */
export async function funnelCalculation(ctx: JobContext): Promise<JobResult> {
  const result = emptyResult();
  for (const date of recentDays(ctx.now)) {
    const { from, to } = dayRange(date);
    const steps = await AppEventModel.aggregate<{ _id: string; pod_views: number; booking_starts: number; payment_starts: number }>([
      { $match: { occurred_at: { $gte: from, $lt: to }, event_name: { $in: ['pod_viewed', 'pod_booking_started', 'payment_started'] } } },
      {
        $group: {
          _id: '$platform',
          pod_views: { $sum: { $cond: [{ $eq: ['$event_name', 'pod_viewed'] }, 1, 0] } },
          booking_starts: { $sum: { $cond: [{ $eq: ['$event_name', 'pod_booking_started'] }, 1, 0] } },
          payment_starts: { $sum: { $cond: [{ $eq: ['$event_name', 'payment_started'] }, 1, 0] } },
        },
      },
    ]);
    const [joined, paid] = await Promise.all([outcomeOccurrences('POD_JOINED', { from, to }), outcomeOccurrences('PAYMENT_SUCCEEDED', { from, to })]);
    // Server records carry no platform: they are kept on an "all" row beside the per-platform device steps.
    const rows = [
      ...steps.map((row) => ({ date, platform: row._id || 'unknown', pod_views: row.pod_views, booking_starts: row.booking_starts, payment_starts: row.payment_starts, pods_joined: 0, payments_succeeded: 0 })),
      { date, platform: 'all', pod_views: 0, booking_starts: 0, payment_starts: 0, pods_joined: joined.length, payments_succeeded: paid.length },
    ];
    result.processed += rows.length;
    if (ctx.dryRun) continue;
    await withTransaction(async (session) => {
      await ConversionDailyModel.deleteMany({ date }, { session });
      await ConversionDailyModel.insertMany(rows, { session });
    });
  }
  return result;
}

const COMPRESS_AFTER_DAYS = 90;

/** Monday of the week a day falls in, as YYYY-MM-DD (UTC). */
export function weekOf(date: string): string {
  const at = new Date(`${date}T00:00:00Z`);
  const back = (at.getUTCDay() + 6) % 7;
  return ymd(new Date(at.getTime() - back * DAY_MS));
}

/**
 * Data compression: heatmap cells older than 90 days are folded from daily
 * rows into weekly ones (dated the Monday), keeping every count. Old heatmaps
 * still draw exactly; they lose only the day-by-day split.
 */
export async function dataCompression(ctx: JobContext): Promise<JobResult> {
  const before = ymd(new Date(ctx.now.getTime() - COMPRESS_AFTER_DAYS * DAY_MS));
  const days = (await HeatmapCellModel.distinct('date', { date: { $lt: before } })).map(String).filter((date) => weekOf(date) !== date).sort().slice(0, 14);
  const result = emptyResult({ days });
  for (const date of days) {
    if (Date.now() > ctx.deadline || (await ctx.isCancelled())) break;
    const cells = await HeatmapCellModel.find({ date }).lean();
    result.processed += cells.length;
    if (ctx.dryRun || cells.length === 0) continue;
    const week = weekOf(date);
    await withTransaction(async (session) => {
      await HeatmapCellModel.bulkWrite(
        cells.map((cell) => ({
          updateOne: {
            filter: { date: week, platform: cell.platform, app_version: cell.app_version, screen: cell.screen, layout_key: cell.layout_key, kind: cell.kind, bx: cell.bx, by: cell.by },
            update: { $inc: { count: cell.count } },
            upsert: true,
          },
        })),
        { session }
      );
      const removed = await HeatmapCellModel.deleteMany({ date }, { session });
      result.deleted += removed.deletedCount;
    });
  }
  return result;
}

/** Saves the last seven days' Behaviour Intelligence findings, so their history outlives the raw events. */
export async function intelligenceProcessing(ctx: JobContext): Promise<JobResult> {
  const insights = await behaviourInsights(clickstreamScope({ days: 7 }, ctx.now));
  if (!ctx.dryRun) {
    await InsightSnapshotModel.updateOne({ kind: 'INSIGHTS', date: ymd(ctx.now) }, { $set: { payload: insights } }, { upsert: true });
  }
  return { ...emptyResult({ insights: insights.insights.length }), processed: insights.insights.length };
}

/** Weekly cohort retention, saved once a week. */
export async function retentionAnalysis(ctx: JobContext): Promise<JobResult> {
  const scope = clickstreamScope({ days: 84 }, ctx.now);
  const retention = await productRetention(scope.product, 'FIRST_SEEN', 'WEEK');
  if (!ctx.dryRun) {
    await InsightSnapshotModel.updateOne({ kind: 'RETENTION', date: ymd(ctx.now) }, { $set: { payload: retention as unknown as Record<string, unknown> } }, { upsert: true });
  }
  return { ...emptyResult({ cohorts: retention.rows.length }), processed: retention.rows.length };
}
