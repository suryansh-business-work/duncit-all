import { AppEventModel } from '../../appEvent.model';
import { scopePeriod } from '../../product/product.filter';
import { clickstreamEventMatch, type ClickstreamScope } from './clickstreamFilter';

/**
 * User journeys: the screens people move through, in order. For one person,
 * each session's path; for everybody, the most common moves from one screen
 * to the next (what a flow diagram draws) and the screens sessions end on.
 */

const MAX_SESSIONS = 50;
const MAX_STEPS = 60;

export async function userJourney(scope: ClickstreamScope) {
  const match = { ...clickstreamEventMatch(scope), event_name: { $in: ['screen_view', 'app_background', 'app_foreground'] } };
  const sessions = await AppEventModel.aggregate<{ _id: string; platform: string; started: Date; ended: Date; steps: { screen: string; at: Date; name: string; spent: number | null }[] }>([
    { $match: match },
    { $sort: { occurred_at: 1 } },
    {
      $group: {
        _id: '$session_id',
        platform: { $first: '$platform' },
        started: { $min: '$occurred_at' },
        ended: { $max: '$occurred_at' },
        steps: { $push: { screen: '$screen_name', at: '$occurred_at', name: '$event_name', spent: '$duration_ms' } },
      },
    },
    { $sort: { started: -1 } },
    { $limit: MAX_SESSIONS },
  ]).allowDiskUse(true);
  return {
    period: scopePeriod(scope.product),
    sessions: sessions.map((session) => ({
      session_id: session._id,
      platform: session.platform,
      started_at: session.started.toISOString(),
      ended_at: session.ended.toISOString(),
      steps: session.steps.slice(0, MAX_STEPS).map((step) => ({
        screen: step.screen,
        event_name: step.name,
        at: step.at.toISOString(),
        duration_ms: step.spent,
      })),
      truncated: session.steps.length > MAX_STEPS,
    })),
  };
}

/** The most common screen-to-screen moves, and the screens sessions most often end on. */
export async function globalJourneys(scope: ClickstreamScope, limit = 30) {
  const match = { ...clickstreamEventMatch(scope), event_name: 'screen_view', previous_screen: { $ne: '' } };
  const [moves, exits] = await Promise.all([
    AppEventModel.aggregate<{ _id: { from: string; to: string }; count: number }>([
      { $match: match },
      { $group: { _id: { from: '$previous_screen', to: '$screen_name' }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: Math.min(Math.max(limit, 1), 100) },
    ]).allowDiskUse(true),
    AppEventModel.aggregate<{ _id: string; count: number }>([
      { $match: { ...clickstreamEventMatch(scope), event_name: 'app_background' } },
      { $group: { _id: '$screen_name', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 15 },
    ]),
  ]);
  return {
    period: scopePeriod(scope.product),
    transitions: moves.map((row) => ({ from: row._id.from, to: row._id.to, count: row.count })),
    exit_screens: exits.filter((row) => row._id).map((row) => ({ key: row._id, count: row.count })),
  };
}

/**
 * What a person (or everybody) shows interest in: categories and entities
 * they opened, clicked or viewed, weighted (click 3, view 2, impression 1).
 * Observed engagement, not a claim about intent.
 */
export async function userInterests(scope: ClickstreamScope) {
  const match = {
    ...clickstreamEventMatch(scope),
    event_name: { $in: ['element_click', 'element_viewed', 'element_impression', 'pod_viewed', 'club_viewed', 'host_viewed', 'venue_viewed', 'shop_product_viewed', 'search_result_clicked'] },
  };
  const weight = {
    $switch: {
      branches: [
        { case: { $in: ['$event_name', ['element_click', 'search_result_clicked']] }, then: 3 },
        { case: { $in: ['$event_name', ['element_viewed', 'pod_viewed', 'club_viewed', 'host_viewed', 'venue_viewed', 'shop_product_viewed']] }, then: 2 },
      ],
      default: 1,
    },
  };
  const [categories, entities] = await Promise.all([
    AppEventModel.aggregate<{ _id: string; score: number; events: number }>([
      { $match: { ...match, super_category_slug: { $nin: [null, ''] } } },
      { $group: { _id: '$super_category_slug', score: { $sum: weight }, events: { $sum: 1 } } },
      { $sort: { score: -1 } },
      { $limit: 20 },
    ]),
    AppEventModel.aggregate<{ _id: { type: string; id: string }; score: number; events: number }>([
      { $match: { ...match, 'micro.entity_type': { $exists: true } } },
      { $group: { _id: { type: '$micro.entity_type', id: '$micro.entity_id' }, score: { $sum: weight }, events: { $sum: 1 } } },
      { $sort: { score: -1 } },
      { $limit: 30 },
    ]),
  ]);
  return {
    period: scopePeriod(scope.product),
    basis: 'OBSERVED',
    categories: categories.map((row) => ({ key: row._id, score: row.score, events: row.events })),
    entities: entities.map((row) => ({ entity_type: row._id.type, entity_id: row._id.id ?? '', score: row.score, events: row.events })),
  };
}

/**
 * Content that was presented or seen but never opened: per entity (a pod, a
 * club, a banner), how often it was presented, came into view, and was
 * clicked — listed when it was seen and not clicked. Give a user to see what
 * one person scrolled past.
 */
export async function ignoredContent(scope: ClickstreamScope, entityType?: string | null, limit = 50) {
  const match: Record<string, unknown> = {
    ...clickstreamEventMatch(scope),
    event_name: { $in: ['element_presented', 'pod_presented', 'ad_presented', 'element_impression', 'element_viewed', 'element_click', 'pod_viewed', 'ad_clicked'] },
    'micro.entity_id': { $exists: true },
  };
  if (entityType) match['micro.entity_type'] = entityType;
  const count = (names: string[]) => ({ $sum: { $cond: [{ $in: ['$event_name', names] }, 1, 0] } });
  const rows = await AppEventModel.aggregate<{ _id: { type: string; id: string }; presented: number; seen: number; clicked: number; last: Date }>([
    { $match: match },
    {
      $group: {
        _id: { type: '$micro.entity_type', id: '$micro.entity_id' },
        presented: count(['element_presented', 'pod_presented', 'ad_presented']),
        seen: count(['element_impression', 'element_viewed']),
        clicked: count(['element_click', 'pod_viewed', 'ad_clicked']),
        last: { $max: '$occurred_at' },
      },
    },
    { $match: { clicked: 0, $or: [{ presented: { $gt: 0 } }, { seen: { $gt: 0 } }] } },
    { $sort: { seen: -1, presented: -1 } },
    { $limit: Math.min(Math.max(limit, 1), 200) },
  ]).allowDiskUse(true);
  return {
    period: scopePeriod(scope.product),
    items: rows.map((row) => ({
      entity_type: row._id.type ?? '',
      entity_id: row._id.id ?? '',
      presented: row.presented,
      seen: row.seen,
      clicked: row.clicked,
      last_seen_at: row.last.toISOString(),
    })),
  };
}
