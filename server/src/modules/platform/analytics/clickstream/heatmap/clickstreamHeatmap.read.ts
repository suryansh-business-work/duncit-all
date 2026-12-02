import { GraphQLError } from 'graphql';
import { AppEventModel } from '../../appEvent.model';
import { scopePeriod } from '../../product/product.filter';
import { clickstreamEventMatch, type ClickstreamScope } from '../analytics/clickstreamFilter';
import { kindExpr } from './clickstreamHeatmap.aggregate';
import { binExpressions, GRID_COLUMNS, KIND_EVENTS, layoutKeyExpr, MAX_SCREENS, onGridMatch, rowsPerScreen } from './clickstreamHeatmap.grid';
import { HeatmapCellModel, ScrollDepthCellModel, type HeatmapKind } from './clickstreamHeatmap.model';

/**
 * Reading heatmaps. A heatmap is always one screen in one layout: the cells of
 * the period summed square by square, from the yearly rollup when the filter
 * only uses what the rollup keeps (platform, version, screen, layout, kind,
 * days), or straight from the raw touches (kept 30 days) when it narrows by
 * device type, segment, campaign or session.
 */

export interface HeatmapQuery {
  screen: string;
  layout_key?: string | null;
  kind?: HeatmapKind | null;
  device_type?: string | null;
  segment?: 'signed_in' | 'anonymous' | null;
}

const ymd = (at: Date) => at.toISOString().slice(0, 10);
const MAX_CELLS = 20_000;

function needsRaw(scope: ClickstreamScope, query: HeatmapQuery): boolean {
  const input = scope.input;
  return Boolean(query.device_type || query.segment || input.session_id || input.campaign_id || input.user_id || input.component_id || input.entity_id);
}

/** The layouts a screen was seen in during the period, busiest first. */
export async function listHeatmaps(scope: ClickstreamScope, screen?: string | null, limit = 50) {
  const match: Record<string, unknown> = { date: { $gte: ymd(scope.product.window.from), $lte: ymd(scope.product.window.to) } };
  if (screen) match.screen = screen;
  if (scope.product.platform) match.platform = scope.product.platform;
  if (scope.product.appVersion) match.app_version = scope.product.appVersion;
  const rows = await HeatmapCellModel.aggregate<{ _id: { screen: string; layout_key: string }; touches: number; platforms: string[]; last: string }>([
    { $match: match },
    { $group: { _id: { screen: '$screen', layout_key: '$layout_key' }, touches: { $sum: '$count' }, platforms: { $addToSet: '$platform' }, last: { $max: '$date' } } },
    { $sort: { touches: -1 } },
    { $limit: Math.min(Math.max(limit, 1), 200) },
  ]);
  return {
    period: scopePeriod(scope.product),
    heatmaps: rows.map((row) => ({ screen: row._id.screen, layout_key: row._id.layout_key, touches: row.touches, platforms: row.platforms, last_date: row.last })),
  };
}

/** The busiest layout of a screen when none was asked for. */
async function busiestLayout(scope: ClickstreamScope, screen: string): Promise<string> {
  const { heatmaps } = await listHeatmaps(scope, screen, 1);
  if (!heatmaps[0]) throw new GraphQLError(`No touches were recorded on ${screen} in this period.`, { extensions: { code: 'NOT_FOUND' } });
  return heatmaps[0].layout_key;
}

async function cellsFromRollup(scope: ClickstreamScope, query: HeatmapQuery, layout: string, kinds: HeatmapKind[]) {
  const match: Record<string, unknown> = {
    screen: query.screen, layout_key: layout, kind: { $in: kinds },
    date: { $gte: ymd(scope.product.window.from), $lte: ymd(scope.product.window.to) },
  };
  if (scope.product.platform) match.platform = scope.product.platform;
  if (scope.product.appVersion) match.app_version = scope.product.appVersion;
  return HeatmapCellModel.aggregate<{ _id: { bx: number; by: number; kind: HeatmapKind }; count: number }>([
    { $match: match },
    { $group: { _id: { bx: '$bx', by: '$by', kind: '$kind' }, count: { $sum: '$count' } } },
    { $limit: MAX_CELLS },
  ]);
}

async function cellsFromRaw(scope: ClickstreamScope, query: HeatmapQuery, layout: string, kinds: HeatmapKind[]) {
  const match: Record<string, unknown> = {
    ...clickstreamEventMatch(scope),
    screen_name: query.screen,
    event_name: { $in: kinds.flatMap((kind) => KIND_EVENTS[kind]) },
    ...onGridMatch,
  };
  if (query.device_type) match.device_type = query.device_type;
  if (query.segment === 'signed_in') match.user_id = { $ne: null };
  if (query.segment === 'anonymous') match.user_id = null;
  return AppEventModel.aggregate<{ _id: { bx: number; by: number; kind: HeatmapKind }; count: number }>([
    { $match: match },
    { $addFields: { layout_key: layoutKeyExpr } },
    { $match: { layout_key: layout } },
    { $group: { _id: { ...binExpressions, kind: kindExpr }, count: { $sum: 1 } } },
    { $limit: MAX_CELLS },
  ]).allowDiskUse(true);
}

export async function getHeatmap(scope: ClickstreamScope, query: HeatmapQuery) {
  const layout = query.layout_key || (await busiestLayout(scope, query.screen));
  const kinds = query.kind ? [query.kind] : (Object.keys(KIND_EVENTS) as HeatmapKind[]);
  const raw = needsRaw(scope, query);
  const [cells, scroll] = await Promise.all([
    raw ? cellsFromRaw(scope, query, layout, kinds) : cellsFromRollup(scope, query, layout, kinds),
    scrollBands(scope, query.screen, layout),
  ]);
  const perScreen = rowsPerScreen(layout);
  const rows = cells.reduce((max, cell) => Math.max(max, cell._id.by + 1), perScreen);
  const total = cells.reduce((sum, cell) => sum + cell.count, 0);
  return {
    period: scopePeriod(scope.product),
    screen: query.screen,
    layout_key: layout,
    source: raw ? 'RAW' : 'ROLLUP',
    columns: GRID_COLUMNS,
    rows: Math.min(rows, perScreen * MAX_SCREENS),
    rows_per_screen: perScreen,
    total,
    max: cells.reduce((max, cell) => Math.max(max, cell.count), 0),
    cells: cells.map((cell) => ({ x: cell._id.bx, y: cell._id.by, kind: cell._id.kind, count: cell.count })),
    scroll,
  };
}

/** Sessions per deepest-scroll band, and the share that reached at least each band. */
async function scrollBands(scope: ClickstreamScope, screen: string, layout: string) {
  const match: Record<string, unknown> = { screen, layout_key: layout, date: { $gte: ymd(scope.product.window.from), $lte: ymd(scope.product.window.to) } };
  if (scope.product.platform) match.platform = scope.product.platform;
  const rows = await ScrollDepthCellModel.aggregate<{ _id: number; sessions: number }>([
    { $match: match },
    { $group: { _id: '$band', sessions: { $sum: '$sessions' } } },
    { $sort: { _id: 1 } },
  ]);
  const total = rows.reduce((sum, row) => sum + row.sessions, 0);
  let below = 0;
  return rows.map((row) => {
    const reached = total > 0 ? (total - below) / total : 0;
    below += row.sessions;
    return { band: row._id, sessions: row.sessions, reached_share: reached };
  });
}

/**
 * Component exposure, attention proxy and ignored components on one screen:
 * each tracked component's average box with how often it was seen, for how
 * long, and clicked. Attention is time in view weighted by visibility — a
 * proxy from viewport exposure and interaction, never eye tracking.
 */
export async function componentHeatmap(scope: ClickstreamScope, screen: string) {
  const match = {
    ...clickstreamEventMatch(scope),
    screen_name: screen,
    element_id: { $ne: '' },
    event_name: { $in: ['element_impression', 'element_viewed', 'element_hidden', 'element_click'] },
  };
  const rows = await AppEventModel.aggregate<{ _id: string; x: number | null; y: number | null; w: number | null; h: number | null; seen: number; clicks: number; exposure: number; visibility: number | null }>([
    { $match: match },
    {
      $group: {
        _id: '$element_id',
        x: { $avg: '$micro.component_x' }, y: { $avg: '$micro.component_y' }, w: { $avg: '$micro.component_w' }, h: { $avg: '$micro.component_h' },
        seen: { $sum: { $cond: [{ $eq: ['$event_name', 'element_impression'] }, 1, 0] } },
        clicks: { $sum: { $cond: [{ $eq: ['$event_name', 'element_click'] }, 1, 0] } },
        exposure: { $sum: { $cond: [{ $eq: ['$event_name', 'element_hidden'] }, { $ifNull: ['$duration_ms', 0] }, 0] } },
        visibility: { $avg: '$micro.visibility_pct' },
      },
    },
    { $sort: { seen: -1 } },
    { $limit: 300 },
  ]).allowDiskUse(true);
  return {
    period: scopePeriod(scope.product),
    screen,
    note: 'Attention is a proxy from time in view and visibility, not eye tracking.',
    components: rows.map((row) => ({
      component_id: row._id,
      x: row.x, y: row.y, w: row.w, h: row.h,
      impressions: row.seen,
      clicks: row.clicks,
      exposure_ms: row.exposure,
      attention: Math.round(row.exposure * ((row.visibility ?? 100) / 100)),
      ignored: row.seen > 0 && row.clicks === 0,
    })),
  };
}

/** Two heatmaps of the same screen and layout side by side (platforms, versions or periods) with their square-by-square difference. */
export async function compareHeatmaps(left: { scope: ClickstreamScope; query: HeatmapQuery }, right: { scope: ClickstreamScope; query: HeatmapQuery }) {
  // One kind on both sides, so each square has one count to compare.
  const kind = left.query.kind ?? 'TAP';
  const a = await getHeatmap(left.scope, { ...left.query, kind });
  const b = await getHeatmap(right.scope, { ...right.query, kind, layout_key: right.query.layout_key ?? a.layout_key });
  if (a.layout_key !== b.layout_key) {
    throw new GraphQLError('These heatmaps are of different layouts and cannot be compared square by square.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const share = (count: number, total: number) => (total > 0 ? count / total : 0);
  const keyOf = (cell: { x: number; y: number }) => `${cell.x}:${cell.y}`;
  const rightCounts = new Map(b.cells.map((cell) => [keyOf(cell), cell.count]));
  const leftCounts = new Map(a.cells.map((cell) => [keyOf(cell), cell.count]));
  const keys = new Set([...leftCounts.keys(), ...rightCounts.keys()]);
  const diff = [...keys].map((key) => {
    const [x, y] = key.split(':').map(Number);
    return { x, y, kind: 'DIFF', count: Math.round((share(leftCounts.get(key) ?? 0, a.total) - share(rightCounts.get(key) ?? 0, b.total)) * 10_000) };
  });
  return { left: a, right: b, diff, note: 'diff = left share minus right share of touches per square, in hundredths of a percent.' };
}
