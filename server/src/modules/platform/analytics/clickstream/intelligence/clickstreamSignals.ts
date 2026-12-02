import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { scopePeriod, sessionMatch } from '../../product/product.filter';
import { clickstreamEventMatch, namesOfCategory, type ClickstreamScope } from '../analytics/clickstreamFilter';
import { screenPerformance } from '../analytics/clickstreamPerformance';
import { confidenceOf } from './clickstreamInsights';

/**
 * The statistical signals of Behaviour Intelligence: who engages how much,
 * which screens give the best experience, how networks and notifications
 * behave, how experiments compare, where recommendations get picked, and
 * which patterns look automated. Predictions are heuristic scores, labelled
 * INFERRED with the factors behind them — never a verdict about a person.
 */

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);
const DAY_MS = 24 * 3_600_000;

/** Engagement segments by sessions in the period: power (10+), regular (3–9), casual (1–2). */
export async function behaviourSegments(scope: ClickstreamScope) {
  const rows = await AppSessionModel.aggregate<{ _id: string; count: number }>([
    { $match: sessionMatch(scope.product) },
    { $group: { _id: { $ifNull: [{ $toString: '$user_id' }, '$device_id'] }, sessions: { $sum: 1 } } },
    {
      $group: {
        _id: { $switch: { branches: [{ case: { $gte: ['$sessions', 10] }, then: 'power' }, { case: { $gte: ['$sessions', 3] }, then: 'regular' }], default: 'casual' } },
        count: { $sum: 1 },
      },
    },
  ]).allowDiskUse(true);
  return { period: scopePeriod(scope.product), basis: 'OBSERVED', segments: rows.map((row) => ({ key: row._id, count: row.count })) };
}

/**
 * Heuristic churn risk for members active in the four weeks before the period
 * ends: recent inactivity, fewer sessions than the fortnight before, and
 * frustration raise it. A score with its factors — an INFERRED signal for a
 * person deciding what to do, not a decision.
 */
export async function predictiveSignals(scope: ClickstreamScope, limit = 50) {
  const end = scope.product.window.to;
  const recentFrom = new Date(end.getTime() - 14 * DAY_MS);
  const priorFrom = new Date(end.getTime() - 28 * DAY_MS);
  const frustration = namesOfCategory('FRUSTRATION');
  const rows = await AppEventModel.aggregate<{ _id: string; last: Date; recent: number; prior: number; frustration: number; bookings: number }>([
    { $match: { occurred_at: { $gte: priorFrom, $lt: end }, user_id: { $ne: null }, ...(scope.product.platform ? { platform: scope.product.platform } : {}) } },
    {
      $group: {
        _id: { $toString: '$user_id' },
        last: { $max: '$occurred_at' },
        recent: { $sum: { $cond: [{ $and: [{ $eq: ['$event_name', 'session_started'] }, { $gte: ['$occurred_at', recentFrom] }] }, 1, 0] } },
        prior: { $sum: { $cond: [{ $and: [{ $eq: ['$event_name', 'session_started'] }, { $lt: ['$occurred_at', recentFrom] }] }, 1, 0] } },
        frustration: { $sum: { $cond: [{ $in: ['$event_name', frustration] }, 1, 0] } },
        bookings: { $sum: { $cond: [{ $eq: ['$event_name', 'pod_booking_started'] }, 1, 0] } },
      },
    },
    { $limit: 20_000 },
  ]).allowDiskUse(true);
  const scored = rows.map((row) => {
    const idleDays = (end.getTime() - row.last.getTime()) / DAY_MS;
    const decline = row.prior > 0 ? Math.max(0, (row.prior - row.recent) / row.prior) : 0;
    const factors = { idle_days: Math.round(idleDays), session_decline: Math.round(decline * 100) / 100, frustration_events: row.frustration };
    const score = Math.min(1, 0.5 * Math.min(1, idleDays / 14) + 0.35 * decline + 0.15 * Math.min(1, row.frustration / 10));
    const conversion = Math.min(1, 0.6 * Math.min(1, row.bookings / 3) + 0.4 * Math.max(0, 1 - idleDays / 7));
    return { user_id: row._id, churn_risk: Math.round(score * 100) / 100, conversion_probability: Math.round(conversion * 100) / 100, factors };
  });
  return {
    period: scopePeriod(scope.product),
    basis: 'INFERRED',
    method: 'Heuristic score from inactivity, session decline, frustration and booking starts — not a trained model; review before acting.',
    at_risk: scored.filter((row) => row.churn_risk >= 0.5).sort((a, b) => b.churn_risk - a.churn_risk).slice(0, limit),
    likely_to_convert: scored.filter((row) => row.conversion_probability >= 0.5).sort((a, b) => b.conversion_probability - a.conversion_probability).slice(0, limit),
    members_scored: scored.length,
  };
}

/** UX Quality Score per screen, 0–100: starts at 100 and loses points for exits, frustration, errors and slow loads. */
export async function uxQuality(scope: ClickstreamScope) {
  const { screens } = await screenPerformance(scope, 100);
  const scoredScreens = screens
    .filter((screen) => screen.views >= 20)
    .map((screen) => {
      const penalty =
        30 * Math.min(1, screen.exit_rate) +
        30 * Math.min(1, ratio(screen.frustration_events, screen.views) * 5) +
        25 * Math.min(1, ratio(screen.errors, screen.views) * 10) +
        15 * Math.min(1, (screen.load_p90_ms ?? 0) / 6_000);
      return { screen_name: screen.screen_name, score: Math.round(100 - penalty), views: screen.views, confidence: confidenceOf(screen.views) };
    })
    .sort((a, b) => a.score - b.score);
  const overall = scoredScreens.length ? Math.round(scoredScreens.reduce((sum, row) => sum + row.score * row.views, 0) / scoredScreens.reduce((sum, row) => sum + row.views, 0)) : null;
  return { period: scopePeriod(scope.product), overall, screens: scoredScreens };
}

/** Events and failures by network type (only while Network Metadata is collected). */
export async function networkIntelligence(scope: ClickstreamScope) {
  const rows = await AppEventModel.aggregate<{ _id: string; events: number; failures: number; slow: number }>([
    { $match: { ...clickstreamEventMatch(scope), 'micro.network_type': { $exists: true } } },
    {
      $group: {
        _id: '$micro.network_type',
        events: { $sum: 1 },
        failures: { $sum: { $cond: [{ $eq: ['$event_name', 'network_failure'] }, 1, 0] } },
        slow: { $sum: { $cond: [{ $eq: ['$event_name', 'api_slow'] }, 1, 0] } },
      },
    },
  ]);
  return { period: scopePeriod(scope.product), networks: rows.map((row) => ({ network: row._id, events: row.events, failures: row.failures, slow_calls: row.slow, failure_rate: ratio(row.failures, row.events) })) };
}

/** Notifications opened, and how many of those sessions went on to open a pod or start a booking. */
export async function notificationEffectiveness(scope: ClickstreamScope) {
  const opened = await AppEventModel.find({ ...clickstreamEventMatch(scope), event_name: 'notification_opened' }).select('session_id metadata').limit(10_000).lean();
  const sessions = [...new Set(opened.map((row) => row.session_id))];
  const followed = sessions.length
    ? await AppEventModel.distinct('session_id', { session_id: { $in: sessions }, event_name: { $in: ['pod_viewed', 'pod_booking_started'] } })
    : [];
  return { period: scopePeriod(scope.product), opened: opened.length, sessions: sessions.length, sessions_with_engagement: followed.length, engagement_rate: ratio(followed.length, sessions.length) };
}

/**
 * CRM workflow efficiency for the team as a whole — never ranked person by
 * person here, and never used to take a decision about anyone automatically.
 */
export async function crmWorkflow(scope: ClickstreamScope) {
  const rows = await AppEventModel.aggregate<{ _id: string; count: number; people: number }>([
    { $match: { ...clickstreamEventMatch(scope), platform: { $in: ['crm_android', 'crm_ios'] }, event_name: { $regex: '^crm_' } } },
    { $group: { _id: { name: '$event_name', who: '$user_id' }, count: { $sum: 1 } } },
    { $group: { _id: '$_id.name', count: { $sum: '$count' }, people: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  return {
    period: scopePeriod(scope.product),
    note: 'Team-level counts only; not for automatic decisions about any employee.',
    actions: rows.map((row) => ({ key: row._id, count: row.count, people: row.people, per_person: Math.round(ratio(row.count, row.people) * 10) / 10 })),
  };
}

/** Experiments: sessions and booking starts per flag context (the variants an app reported). */
export async function abTesting(scope: ClickstreamScope) {
  const rows = await AppEventModel.aggregate<{ _id: string; sessions: number; bookings: number }>([
    { $match: { ...clickstreamEventMatch(scope), 'micro.flag_context': { $exists: true } } },
    { $group: { _id: { flags: '$micro.flag_context', session: '$session_id' }, bookings: { $sum: { $cond: [{ $eq: ['$event_name', 'pod_booking_started'] }, 1, 0] } } } },
    { $group: { _id: '$_id.flags', sessions: { $sum: 1 }, bookings: { $sum: { $cond: [{ $gt: ['$bookings', 0] }, 1, 0] } } } },
    { $sort: { sessions: -1 } },
    { $limit: 50 },
  ]).allowDiskUse(true);
  return { period: scopePeriod(scope.product), variants: rows.map((row) => ({ flags: row._id, sessions: row.sessions, sessions_with_booking: row.bookings, rate: ratio(row.bookings, row.sessions), confidence: confidenceOf(row.sessions) })) };
}

/** Rails and sections (by parent component): how often what they show is seen and picked — recommendation performance. */
export async function railPerformance(scope: ClickstreamScope) {
  const rows = await AppEventModel.aggregate<{ _id: string; seen: number; clicks: number }>([
    { $match: { ...clickstreamEventMatch(scope), 'micro.parent_component_id': { $exists: true }, event_name: { $in: ['element_impression', 'element_click'] } } },
    { $group: { _id: '$micro.parent_component_id', seen: { $sum: { $cond: [{ $eq: ['$event_name', 'element_impression'] }, 1, 0] } }, clicks: { $sum: { $cond: [{ $eq: ['$event_name', 'element_click'] }, 1, 0] } } } },
    { $sort: { seen: -1 } },
    { $limit: 50 },
  ]);
  return { period: scopePeriod(scope.product), rails: rows.map((row) => ({ rail: row._id, seen: row.seen, clicks: row.clicks, click_through_rate: ratio(row.clicks, row.seen) })) };
}

/** Patterns worth a human look: one device behind many accounts, or sessions faster than a person taps. INFERRED. */
export async function fraudIndicators(scope: ClickstreamScope) {
  const match = clickstreamEventMatch(scope);
  const [shared, rapid] = await Promise.all([
    AppEventModel.aggregate<{ _id: string; accounts: number }>([
      { $match: { ...match, user_id: { $ne: null } } },
      { $group: { _id: { device: '$device_id', user: '$user_id' } } },
      { $group: { _id: '$_id.device', accounts: { $sum: 1 } } },
      { $match: { accounts: { $gte: 4 } } },
      { $sort: { accounts: -1 } },
      { $limit: 50 },
    ]).allowDiskUse(true),
    AppSessionModel.find({ ...sessionMatch(scope.product), duration_ms: { $gt: 0 }, events: { $gte: 200 } })
      .select('session_id events duration_ms platform')
      .limit(500)
      .lean(),
  ]);
  const automated = rapid.filter((session) => session.events / (session.duration_ms / 1000) > 5).slice(0, 50);
  return {
    period: scopePeriod(scope.product),
    basis: 'INFERRED',
    note: 'Indicators for review, not findings of fraud.',
    shared_devices: shared.map((row) => ({ device: `${row._id.slice(0, 6)}…`, accounts: row.accounts })),
    rapid_sessions: automated.map((session) => ({ session_id: session.session_id, platform: session.platform, events_per_second: Math.round((session.events / (session.duration_ms / 1000)) * 10) / 10 })),
  };
}

