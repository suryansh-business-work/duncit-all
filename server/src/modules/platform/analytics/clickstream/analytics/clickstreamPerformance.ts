import { AppEventModel } from '../../appEvent.model';
import { elementKeyExpr } from '../../product/product.elements';
import { scopePeriod } from '../../product/product.filter';
import { clickstreamEventMatch, namesOfCategory, type ClickstreamScope } from './clickstreamFilter';

/**
 * How components and screens perform. Components: presented → impression →
 * viewed → clicked, with the click-through rate on what was actually seen,
 * average exposure, and frustration on them. Screens: views, time spent, exits,
 * load time (median and 90th percentile), errors and frustration.
 */

const count = (names: readonly string[]) => ({ $sum: { $cond: [{ $in: ['$event_name', names] }, 1, 0] } });
const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

const COMPONENT_ORDER: Readonly<Record<'CLICKS' | 'RAGE' | 'IGNORED', Record<string, 1 | -1>>> = {
  CLICKS: { clicks: -1 },
  RAGE: { rage: -1 },
  IGNORED: { impressions: -1, clicks: 1 },
};

export async function componentPerformance(scope: ClickstreamScope, limit = 50, sort: 'CLICKS' | 'RAGE' | 'IGNORED' = 'CLICKS') {
  const match = {
    ...clickstreamEventMatch(scope),
    event_name: { $in: ['element_presented', 'element_impression', 'element_viewed', 'element_hidden', 'element_click', 'rage_click', 'dead_click'] },
  };
  const order = COMPONENT_ORDER[sort];
  const rows = await AppEventModel.aggregate<{
    _id: string; screen: string; type: string; presented: number; impressions: number; viewed: number; clicks: number; rage: number; dead: number; exposure: number | null;
  }>([
    { $match: match },
    {
      $group: {
        _id: elementKeyExpr,
        screen: { $first: '$screen_name' },
        type: { $first: '$element_type' },
        presented: count(['element_presented']),
        impressions: count(['element_impression']),
        viewed: count(['element_viewed']),
        clicks: count(['element_click']),
        rage: count(['rage_click']),
        dead: count(['dead_click']),
        exposure: { $avg: { $cond: [{ $eq: ['$event_name', 'element_hidden'] }, '$duration_ms', null] } },
      },
    },
    { $match: { _id: { $nin: ['', null] } } },
    { $sort: order },
    { $limit: Math.min(Math.max(limit, 1), 200) },
  ]).allowDiskUse(true);
  return {
    period: scopePeriod(scope.product),
    components: rows.map((row) => ({
      component_id: row._id,
      screen_name: row.screen,
      component_type: row.type,
      presented: row.presented,
      impressions: row.impressions,
      viewed: row.viewed,
      clicks: row.clicks,
      rage_clicks: row.rage,
      dead_clicks: row.dead,
      click_through_rate: ratio(row.clicks, row.impressions || row.viewed),
      rage_rate: ratio(row.rage, row.clicks + row.rage),
      avg_exposure_ms: row.exposure === null ? null : Math.round(row.exposure),
    })),
  };
}

function percentile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export async function screenPerformance(scope: ClickstreamScope, limit = 50) {
  const base = clickstreamEventMatch(scope);
  const errors = namesOfCategory('PERFORMANCE').filter((name) => ['render_error', 'app_crash', 'network_failure', 'app_not_responding'].includes(name));
  const rows = await AppEventModel.aggregate<{
    _id: string; views: number; exits: number; errors: number; frustration: number; time: number | null; loads: number[];
  }>([
    { $match: { ...base, screen_name: { $ne: '' } } },
    {
      $group: {
        _id: '$screen_name',
        views: count(['screen_view']),
        exits: count(['app_background']),
        errors: count(errors),
        frustration: count(namesOfCategory('FRUSTRATION')),
        time: { $avg: { $cond: [{ $in: ['$event_name', ['app_background', 'screen_exited']] }, '$duration_ms', null] } },
        loads: { $push: { $cond: [{ $eq: ['$event_name', 'screen_load'] }, '$duration_ms', '$$REMOVE'] } },
      },
    },
    { $sort: { views: -1 } },
    { $limit: Math.min(Math.max(limit, 1), 200) },
    // Only a sample of load times is needed for the percentiles.
    { $project: { views: 1, exits: 1, errors: 1, frustration: 1, time: 1, loads: { $slice: ['$loads', 2_000] } } },
  ]).allowDiskUse(true);
  return {
    period: scopePeriod(scope.product),
    screens: rows.map((row) => {
      const loads = row.loads.filter((value) => typeof value === 'number').sort((a, b) => a - b);
      return {
        screen_name: row._id,
        views: row.views,
        exits: row.exits,
        exit_rate: ratio(row.exits, row.views),
        errors: row.errors,
        frustration_events: row.frustration,
        avg_time_ms: row.time === null ? null : Math.round(row.time),
        load_p50_ms: percentile(loads, 50),
        load_p90_ms: percentile(loads, 90),
      };
    }),
  };
}

/** Frustration by kind, by screen and by component — where people struggle. */
export async function frustrationAnalysis(scope: ClickstreamScope) {
  const match = { ...clickstreamEventMatch(scope), event_name: { $in: namesOfCategory('FRUSTRATION') } };
  const group = (key: unknown, limit: number) =>
    AppEventModel.aggregate<{ _id: string; count: number }>([
      { $match: match },
      { $group: { _id: key, count: { $sum: 1 } } },
      { $match: { _id: { $nin: ['', null] } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);
  const [byKind, byScreen, byComponent, clicks] = await Promise.all([
    group('$event_name', 20),
    group('$screen_name', 20),
    group(elementKeyExpr, 20),
    AppEventModel.countDocuments({ ...clickstreamEventMatch(scope), event_name: 'element_click' }),
  ]);
  const rage = byKind.find((row) => row._id === 'rage_click')?.count ?? 0;
  return {
    period: scopePeriod(scope.product),
    total: byKind.reduce((sum, row) => sum + row.count, 0),
    rage_click_rate: ratio(rage, clicks + rage),
    by_kind: byKind.map((row) => ({ key: row._id, count: row.count })),
    by_screen: byScreen.map((row) => ({ key: row._id, count: row.count })),
    by_component: byComponent.map((row) => ({ key: row._id, count: row.count })),
  };
}
