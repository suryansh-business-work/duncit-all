import { round6 } from '@modules/ai/aiLimits/aiLimits.allowance';
import { appName } from '@modules/ai/aiLimits/aiLimits.attribution';
import type { AiLimitRow } from '@modules/ai/aiLimits/aiLimits.rows';
import { AI_CHANNELS, AI_LIMIT_STATES, AI_REQUEST_STATUSES, type AiLimitState } from '@modules/ai/aiLimits/aiLimits.types';
import type { AnalyticsWindow } from './window';
import { consoleLink } from './links';
import { bothPeriods, countOf, splitPeriod } from './aggregates';
import { namedSlices } from './aiUsage.analytics';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  tally,
  topSlices,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  loadAiLimits,
  type AiCallDay,
  type AiLimitsData,
  type AppUseRow,
  type DecisionDay,
} from './aiLimits.data';

/**
 * Analytics > AI limits: how many AI calls were stopped before they were sent,
 * who is near or over a limit, who asked for more and what was decided, which
 * apps and portals use the budget, and how much ran on people's own AI
 * subscriptions, where no limit applies. Money is in US dollars, which is what
 * the limits are set in.
 */

const PAGE = consoleLink('ai', '/limits');
const PEOPLE = consoleLink('ai', '/limits/people');
const APPS = consoleLink('ai', '/limits/apps');
const HISTORY = consoleLink('ai', '/limits/history');
const SUBSCRIPTIONS = consoleLink('ai', '/limits/subscriptions');
const REQUESTS = consoleLink('ai', '/limits/requests');

function periodFigures(data: AiLimitsData, window: AnalyticsWindow) {
  const call = (valueOf: (row: AiCallDay) => number) => splitPeriod(data.days, window, valueOf);
  const decision = (valueOf: (row: DecisionDay) => number) => splitPeriod(data.decisions, window, valueOf);
  return {
    calls: call((row) => row.calls),
    refused: call((row) => row.refused),
    refusedPeople: bothPeriods(data.refusedPeople),
    reached: splitPeriod(data.reached, window, countOf),
    filed: splitPeriod(data.filed, window, countOf),
    approved: decision((row) => row.approved),
    rejected: decision((row) => row.rejected),
    granted: decision((row) => row.granted),
    own: splitPeriod(data.ownDays, window, countOf),
  };
}

type Figures = ReturnType<typeof periodFigures>;

const inState = (rows: readonly AiLimitRow[], state: AiLimitState) => rows.filter((row) => row.state === state).length;

function limitKpis(data: AiLimitsData, figures: Figures): AnalyticsKpi[] {
  const { people, channels, apps } = data.standings;
  const { refused, refusedPeople, reached, filed, approved, rejected, granted, own } = figures;
  const blockedNow = total([...channels, ...people, ...apps].map((row) => row.blocked_calls));
  const worse = { higherIsBetter: false };
  return [
    kpi('lim_refused', refused.now, refused.before, { ...worse, link: HISTORY }),
    kpi('lim_refused_people', refusedPeople.now, refusedPeople.before, { ...worse, link: HISTORY }),
    kpi('lim_blocked_now', blockedNow, null, worse),
    kpi('lim_limits_reached', reached.now, reached.before, { ...worse, link: PEOPLE }),
    kpi('lim_people_near', inState(people, 'NEAR'), null, { ...worse, link: PEOPLE }),
    kpi('lim_people_reached', inState(people, 'REACHED'), null, { ...worse, link: PEOPLE }),
    kpi('lim_people_blocked', inState(people, 'BLOCKED'), null, { ...worse, link: PEOPLE }),
    kpi('lim_requests', filed.now, filed.before, { ...worse, link: REQUESTS }),
    kpi('lim_requests_pending', data.pending, null, { ...worse, link: REQUESTS }),
    kpi(
      'lim_approval_rate',
      pct(approved.now, approved.now + rejected.now),
      pct(approved.before, approved.before + rejected.before),
      { format: 'PERCENT', link: REQUESTS }
    ),
    kpi('lim_granted', round6(granted.now), round6(granted.before), { ...worse, format: 'USD', link: REQUESTS }),
    kpi('lim_own_calls', own.now, own.before, { link: SUBSCRIPTIONS }),
  ];
}

function limitTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const refusals = [
    { key: 'lim_refused', values: figures.refused.series },
    { key: 'lim_limits_reached', values: figures.reached.series },
  ];
  const requests = [
    { key: 'lim_requests', values: figures.filed.series },
    { key: 'lim_approved', values: figures.approved.series },
    { key: 'lim_rejected', values: figures.rejected.series },
  ];
  const work = [
    { key: 'lim_duncit_calls', values: figures.calls.series },
    { key: 'lim_own_calls', values: figures.own.series },
  ];
  return [
    trend('lim_refusals', window, refusals, 'COUNT', HISTORY),
    trend('lim_requests', window, requests, 'COUNT', REQUESTS),
    trend('lim_work', window, work, 'COUNT', HISTORY),
  ];
}

const hasCeiling = (row: AiLimitRow) => row.limit_usd !== null || row.limit_tokens !== null;

/** Calls stopped per app, most first. An app that lost none is not a slice, and a nameless row stays "not set". */
function refusedSlices(apps: readonly AppUseRow[]) {
  const rows = apps.filter((row) => row.refused > 0);
  const names = new Map(rows.filter((row) => row._id !== 'none').map((row) => [row._id, appName(row._id)]));
  return topSlices(new Map(rows.map((row) => [row._id, row.refused])), names);
}

function limitBreakdowns(data: AiLimitsData): AnalyticsBreakdown[] {
  const { people, channels } = data.standings;
  const states = tally(people.map((row) => row.state));
  const spend = new Map(data.places.channels.map((row) => [row._id, round6(row.usd)]));
  const budgets = channels.filter(hasCeiling).map((row) => ({ key: row.key, label: null, value: row.percent }));
  const requests = fixedSlices(AI_REQUEST_STATUSES, countMap(data.byStatus));
  return [
    breakdown('lim_people_state', fixedSlices(AI_LIMIT_STATES, states), { scope: 'ALL_TIME', ordered: true, link: PEOPLE }),
    breakdown('lim_budget_used', budgets, { format: 'PERCENT', scope: 'ALL_TIME', link: APPS }),
    breakdown('lim_spend_by_channel', fixedSlices([...AI_CHANNELS, 'none'], spend), { format: 'USD', link: HISTORY }),
    breakdown('lim_refused_by_app', refusedSlices(data.places.apps), { link: HISTORY }),
    breakdown('lim_request_status', requests, { ordered: true, link: REQUESTS }),
    breakdown('lim_own_by_client', namedSlices(data.ownClients), { link: SUBSCRIPTIONS }),
  ];
}

/** The apps and portals that spent the most in the period, and how much of their own limit is used now. */
function appLeaderboard(data: AiLimitsData): AnalyticsLeaderboard {
  const limits = new Map(data.standings.apps.filter(hasCeiling).map((row) => [row.key, row.percent]));
  return {
    key: 'lim_top_apps',
    columns: [
      { key: 'lim_app_spend', format: 'USD' },
      { key: 'lim_app_calls', format: 'COUNT' },
      { key: 'lim_app_refused', format: 'COUNT' },
      { key: 'lim_app_people', format: 'COUNT' },
      { key: 'lim_app_limit_used', format: 'PERCENT' },
    ],
    rows: data.places.apps
      .filter((row) => row._id !== 'none')
      .sort((a, b) => b.usd - a.usd || b.calls - a.calls || a._id.localeCompare(b._id))
      .slice(0, 10)
      .map((row) => ({
        id: row._id,
        name: appName(row._id),
        caption: null,
        values: [round6(row.usd), row.calls, row.refused, row.people, limits.get(row._id) ?? null],
      })),
    link: APPS,
  };
}

export async function aiLimitsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadAiLimits(window);
  const figures = periodFigures(data, window);
  const sections: EntityAnalyticsSections = {
    kpis: limitKpis(data, figures),
    trends: limitTrends(figures, window),
    breakdowns: limitBreakdowns(data),
    leaderboard: appLeaderboard(data),
  };
  return linkEverything(sections, PAGE);
}
