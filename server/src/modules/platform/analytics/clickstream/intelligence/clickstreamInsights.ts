import { AppEventModel } from '../../appEvent.model';
import { scopePeriod } from '../../product/product.filter';
import { clickstreamEventMatch, namesOfCategory, type ClickstreamScope } from '../analytics/clickstreamFilter';
import { dropoffAnalysis, featureAdoption } from '../analytics/clickstreamFunnels';
import { componentPerformance, screenPerformance } from '../analytics/clickstreamPerformance';

/**
 * Behaviour Intelligence, rule-based and statistical (spec §11). Each finding
 * says whether it is an OBSERVED fact (a measured rate) or an INFERRED reading
 * of one, carries the numbers behind it and a confidence that grows with the
 * sample, and never claims a cause: a screen "is associated with" exits, it
 * does not "cause" them.
 */

export interface Insight {
  id: string;
  kind: string;
  basis: 'OBSERVED' | 'INFERRED';
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  detail: string;
  metric: string;
  value: number;
  baseline: number | null;
  sample: number;
  confidence: number;
  evidence: { type: string; key: string; count: number }[];
}

/** Confidence from sample size alone: 1 − 1/√n, capped — a rate over 400 cases reads 0.95. */
export const confidenceOf = (sample: number): number => (sample <= 0 ? 0 : Math.min(0.95, Math.round((1 - 1 / Math.sqrt(sample)) * 100) / 100));

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const pct = (value: number) => `${Math.round(value * 100)}%`;
const MIN_VIEWS = 50;
const MIN_CLICKS = 20;
const SLOW_P90_MS = 3_000;

async function screenInsights(scope: ClickstreamScope): Promise<Insight[]> {
  const { screens } = await screenPerformance(scope, 100);
  const busy = screens.filter((screen) => screen.views >= MIN_VIEWS);
  const typical = median(busy.map((screen) => screen.exit_rate));
  const exits: Insight[] = busy
    .filter((screen) => typical > 0 && screen.exit_rate >= typical * 2)
    .map((screen) => ({
      id: `exit:${screen.screen_name}`, kind: 'HIGH_EXIT_SCREEN', basis: 'OBSERVED', severity: screen.exit_rate >= typical * 3 ? 'HIGH' : 'MEDIUM',
      title: `${screen.screen_name} is associated with many app exits`,
      detail: `${pct(screen.exit_rate)} of its views end the visit, against a typical ${pct(typical)}.`,
      metric: 'exit_rate', value: screen.exit_rate, baseline: typical, sample: screen.views, confidence: confidenceOf(screen.views),
      evidence: [{ type: 'screen', key: screen.screen_name, count: screen.exits }],
    }));
  const slow: Insight[] = screens
    .filter((screen) => (screen.load_p90_ms ?? 0) >= SLOW_P90_MS)
    .map((screen) => ({
      id: `slow:${screen.screen_name}`, kind: 'SLOW_SCREEN', basis: 'OBSERVED', severity: (screen.load_p90_ms ?? 0) >= SLOW_P90_MS * 2 ? 'HIGH' : 'MEDIUM',
      title: `${screen.screen_name} loads slowly`,
      detail: `One load in ten takes ${Math.round((screen.load_p90_ms ?? 0) / 100) / 10}s or more (median ${Math.round((screen.load_p50_ms ?? 0) / 100) / 10}s).`,
      metric: 'load_p90_ms', value: screen.load_p90_ms ?? 0, baseline: SLOW_P90_MS, sample: screen.views, confidence: confidenceOf(screen.views),
      evidence: [{ type: 'screen', key: screen.screen_name, count: screen.views }],
    }));
  return [...exits, ...slow];
}

async function componentInsights(scope: ClickstreamScope): Promise<Insight[]> {
  const { components } = await componentPerformance(scope, 100, 'RAGE');
  return components
    .filter((component) => component.clicks + component.rage_clicks >= MIN_CLICKS && (component.rage_rate >= 0.1 || component.dead_clicks >= MIN_CLICKS))
    .map((component) => {
      const rage = component.rage_rate >= 0.1;
      return {
        id: `${rage ? 'rage' : 'dead'}:${component.component_id}`,
        kind: rage ? 'RAGE_CLICKS' : 'DEAD_CLICKS',
        basis: 'OBSERVED' as const,
        severity: component.rage_rate >= 0.25 ? 'HIGH' as const : 'MEDIUM' as const,
        title: rage ? `People rage-click ${component.component_id}` : `${component.component_id} gets presses that do nothing`,
        detail: rage
          ? `${pct(component.rage_rate)} of presses on it are rage clicks (${component.rage_clicks}).`
          : `${component.dead_clicks} presses changed nothing on the screen.`,
        metric: rage ? 'rage_rate' : 'dead_clicks',
        value: rage ? component.rage_rate : component.dead_clicks,
        baseline: rage ? 0.1 : null,
        sample: component.clicks + component.rage_clicks,
        confidence: confidenceOf(component.clicks + component.rage_clicks),
        evidence: [{ type: 'component', key: component.component_id, count: rage ? component.rage_clicks : component.dead_clicks }],
      };
    });
}

async function searchInsight(scope: ClickstreamScope): Promise<Insight[]> {
  const match = clickstreamEventMatch(scope);
  const [searches, empty] = await Promise.all([
    AppEventModel.countDocuments({ ...match, event_name: 'search_performed' }),
    AppEventModel.countDocuments({ ...match, event_name: 'search_no_results' }),
  ]);
  const rate = searches > 0 ? empty / searches : 0;
  if (searches < MIN_VIEWS || rate < 0.2) return [];
  return [{
    id: 'search:no_results', kind: 'SEARCH_NO_RESULTS', basis: 'OBSERVED', severity: rate >= 0.4 ? 'HIGH' : 'MEDIUM',
    title: 'Many searches find nothing', detail: `${pct(rate)} of ${searches} searches returned no results.`,
    metric: 'no_result_rate', value: rate, baseline: 0.2, sample: searches, confidence: confidenceOf(searches),
    evidence: [{ type: 'event', key: 'search_no_results', count: empty }],
  }];
}

async function bookingInsight(scope: ClickstreamScope): Promise<Insight[]> {
  const { booking } = await dropoffAnalysis(scope, 10);
  const rate = booking.started > 0 ? booking.abandoned / booking.started : 0;
  if (booking.started < MIN_CLICKS || rate < 0.5) return [];
  const top = booking.by_exit_screen[0];
  return [{
    id: 'booking:abandonment', kind: 'BOOKING_ABANDONMENT', basis: top ? 'INFERRED' : 'OBSERVED', severity: rate >= 0.7 ? 'HIGH' : 'MEDIUM',
    title: 'Most started bookings are not completed',
    detail: `${pct(rate)} of ${booking.started} bookings started on the device had no pod joined on the server within two hours.${top ? ` Abandoned visits most often ended on ${top.key} (${top.count}); this is an association, not a confirmed cause.` : ''}`,
    metric: 'abandonment_rate', value: rate, baseline: 0.5, sample: booking.started, confidence: confidenceOf(booking.started),
    evidence: booking.by_exit_screen.slice(0, 5).map((row) => ({ type: 'exit_screen', key: row.key, count: row.count })),
  }];
}

async function errorTrendInsight(scope: ClickstreamScope): Promise<Insight[]> {
  const errors = ['render_error', 'app_crash', 'network_failure', 'app_not_responding'];
  const { from, to } = scope.product.window;
  const length = to.getTime() - from.getTime();
  const [now, before] = await Promise.all([
    AppEventModel.countDocuments({ ...clickstreamEventMatch(scope), event_name: { $in: errors } }),
    AppEventModel.countDocuments({ ...clickstreamEventMatch(scope, new Date(from.getTime() - length), from), event_name: { $in: errors } }),
  ]);
  if (now < MIN_CLICKS || now <= before * 1.5) return [];
  return [{
    id: 'errors:trend', kind: 'ERROR_INCREASE', basis: 'OBSERVED', severity: now >= before * 3 ? 'HIGH' : 'MEDIUM',
    title: 'Errors increased against the previous period', detail: `${now} errors this period against ${before} in the one before.`,
    metric: 'errors', value: now, baseline: before, sample: now + before, confidence: confidenceOf(now + before),
    evidence: [{ type: 'events', key: errors.join(','), count: now }],
  }];
}

async function adoptionInsights(scope: ClickstreamScope): Promise<Insight[]> {
  const adoption = await featureAdoption(scope);
  return adoption.features
    .filter((feature) => feature.underutilized && adoption.active_users >= 100)
    .map((feature) => ({
      id: `adoption:${feature.key}`, kind: 'UNDERUTILIZED_FEATURE', basis: 'OBSERVED', severity: 'LOW',
      title: `${feature.key} is used by few people`, detail: `${pct(feature.adoption)} of ${adoption.active_users} active people used it this period.`,
      metric: 'adoption', value: feature.adoption, baseline: 0.05, sample: adoption.active_users, confidence: confidenceOf(adoption.active_users),
      evidence: [{ type: 'feature', key: feature.key, count: feature.users }],
    }));
}

const SEVERITY_ORDER = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

export async function behaviourInsights(scope: ClickstreamScope) {
  const groups = await Promise.all([screenInsights(scope), componentInsights(scope), searchInsight(scope), bookingInsight(scope), errorTrendInsight(scope), adoptionInsights(scope)]);
  const insights = groups.flat().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.confidence - a.confidence);
  return {
    period: scopePeriod(scope.product),
    note: 'Observed facts are measured rates; inferred readings are associations, never confirmed causes.',
    frustration_events: await AppEventModel.countDocuments({ ...clickstreamEventMatch(scope), event_name: { $in: namesOfCategory('FRUSTRATION') } }),
    insights,
  };
}
