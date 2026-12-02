import { withTransaction } from '@utils/mongoTransaction';
import { AppEventModel } from '../../appEvent.model';
import { binExpressions, HEATMAP_EVENTS, KIND_EVENTS, layoutKeyExpr, onGridMatch } from './clickstreamHeatmap.grid';
import { HeatmapCellModel, ScrollDepthCellModel, type HeatmapKind } from './clickstreamHeatmap.model';

/**
 * The heatmap rollup of one UTC day: every touch with a point on the grid,
 * counted per platform, version, screen, layout, kind and square; and the
 * deepest scroll of every session on every screen, counted per 10% band.
 *
 * Idempotent: a day is recomputed whole and replaced in one transaction, so a
 * rerun (the job runs for yesterday and today every time) never double counts.
 */

const DAY_MS = 24 * 3_600_000;

export const dayRange = (date: string) => {
  const from = new Date(`${date}T00:00:00.000Z`);
  return { from, to: new Date(from.getTime() + DAY_MS) };
};

export const kindExpr = {
  $switch: {
    branches: (Object.entries(KIND_EVENTS) as [HeatmapKind, readonly string[]][]).map(([kind, names]) => ({ case: { $in: ['$event_name', names] }, then: kind })),
    default: 'TAP',
  },
};

type CellRow = { _id: { platform: string; app_version: string; screen: string; layout_key: string; kind: HeatmapKind; bx: number; by: number }; count: number };
type ScrollRow = { _id: { platform: string; app_version: string; screen: string; layout_key: string; band: number }; sessions: number };

async function cellsOf(date: string): Promise<CellRow[]> {
  const { from, to } = dayRange(date);
  return AppEventModel.aggregate<CellRow>([
    { $match: { occurred_at: { $gte: from, $lt: to }, event_name: { $in: HEATMAP_EVENTS }, screen_name: { $ne: '' }, ...onGridMatch } },
    {
      $group: {
        _id: { platform: '$platform', app_version: '$app_version', screen: '$screen_name', layout_key: layoutKeyExpr, kind: kindExpr, ...binExpressions },
        count: { $sum: 1 },
      },
    },
  ]).allowDiskUse(true);
}

async function scrollOf(date: string): Promise<ScrollRow[]> {
  const { from, to } = dayRange(date);
  return AppEventModel.aggregate<ScrollRow>([
    { $match: { occurred_at: { $gte: from, $lt: to }, event_name: 'scroll_ended', screen_name: { $ne: '' }, 'micro.max_scroll_depth': { $gte: 0 } } },
    {
      $group: {
        _id: { session: '$session_id', platform: '$platform', app_version: '$app_version', screen: '$screen_name', layout_key: layoutKeyExpr },
        depth: { $max: '$micro.max_scroll_depth' },
      },
    },
    {
      $group: {
        _id: {
          platform: '$_id.platform', app_version: '$_id.app_version', screen: '$_id.screen', layout_key: '$_id.layout_key',
          band: { $min: [100, { $multiply: [{ $floor: { $divide: ['$depth', 10] } }, 10] }] },
        },
        sessions: { $sum: 1 },
      },
    },
  ]).allowDiskUse(true);
}

export async function aggregateHeatmapDay(date: string): Promise<{ date: string; cells: number; scroll_bands: number }> {
  const [cells, scroll] = await Promise.all([cellsOf(date), scrollOf(date)]);
  await withTransaction(async (session) => {
    await HeatmapCellModel.deleteMany({ date }, { session });
    await ScrollDepthCellModel.deleteMany({ date }, { session });
    if (cells.length > 0) await HeatmapCellModel.insertMany(cells.map((row) => ({ date, ...row._id, count: row.count })), { session });
    if (scroll.length > 0) await ScrollDepthCellModel.insertMany(scroll.map((row) => ({ date, ...row._id, sessions: row.sessions })), { session });
  });
  return { date, cells: cells.length, scroll_bands: scroll.length };
}

/** The UTC days a range covers, oldest first, at most `max`. */
export function daysBetween(from: Date, to: Date, max = 31): string[] {
  const days: string[] = [];
  for (let at = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()); at <= to.getTime() && days.length < max; at += DAY_MS) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}
