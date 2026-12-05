import type { PipelineStage } from 'mongoose';
import { addDays, addMonths, addWeeks, format, startOfDay, startOfISOWeek, startOfMonth } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { whenTrue, tallyOf } from '@modules/platform/analytics/entity/aggregates';

/**
 * CRM › Leads › Leads Dashboard: the one `$facet` pass each lead collection is
 * read with, and the periods its trend is drawn in. Pure — no database here.
 */

export const DASHBOARD_BUCKETS = ['DAY', 'WEEK', 'MONTH'] as const;
export type DashboardBucket = (typeof DASHBOARD_BUCKETS)[number];

const DAY_MS = 86_400_000;
/** Up to two months a point per day, up to two years a point per week, past that a point per month. */
const DAY_SPAN = 62;
const WEEK_SPAN = 731;
/** A guard against a window that would draw thousands of points. */
export const MAX_POINTS = 400;

const HIGH_PRIORITY = 'High';
/** Scores fall into the five 20-point bands of CRM › Quality Analytics; 100 belongs to the last one. */
const BAND_WIDTH = 20;
const LAST_BAND = 4;

export function bucketFor(from: Date, to: Date): DashboardBucket {
  const span = (to.getTime() - from.getTime()) / DAY_MS;
  if (span <= DAY_SPAN) return 'DAY';
  return span <= WEEK_SPAN ? 'WEEK' : 'MONTH';
}

const START_OF: Record<DashboardBucket, (date: Date) => Date> = { DAY: startOfDay, WEEK: startOfISOWeek, MONTH: startOfMonth };
const NEXT: Record<DashboardBucket, (date: Date) => Date> = {
  DAY: (date) => addDays(date, 1),
  WEEK: (date) => addWeeks(date, 1),
  MONTH: (date) => addMonths(date, 1),
};

/** Every period from `from` to `to` (both included), each named by its first day (yyyy-MM-dd) in the zone. */
export function periodKeys(from: Date, to: Date, bucket: DashboardBucket, zone: string): string[] {
  const end = toZonedTime(to, zone);
  const keys: string[] = [];
  for (let at = START_OF[bucket](toZonedTime(from, zone)); at <= end && keys.length < MAX_POINTS; at = NEXT[bucket](at)) {
    keys.push(format(at, 'yyyy-MM-dd'));
  }
  return keys;
}

/** The instant today ends in the zone: a follow-up before it and after now is due today. */
export function endOfToday(now: Date, zone: string): Date {
  const today = format(toZonedTime(now, zone), 'yyyy-MM-dd');
  return addDays(fromZonedTime(`${today}T00:00:00`, zone), 1);
}

/** Only what the facets read, so a lead's photos and activity log never travel through them. */
const LEAD_FIELDS: PipelineStage.Project = {
  $project: {
    created_at: 1,
    lead_status: 1,
    priority: 1,
    lead_source: 1,
    city: 1,
    assigned_to: 1,
    assigned_user_id: 1,
    next_follow_up_date: 1,
    website: 1,
    instagram_link: 1,
    'contacts.mobile_number': 1,
    'contacts.whatsapp_number': 1,
    'contacts.email': 1,
    'quality.score': 1,
    'quality.qualification': 1,
  },
};

const textOf = (field: string) => ({ $trim: { input: { $ifNull: [field, ''] } } });
const hasText = (field: string) => ({ $gt: [textOf(field), ''] });

/** The field outcomeStage (CRM Leads analytics) tags each lead with: OPEN, WON or LOST by its type's stages. */
const OUTCOME = 'lead_outcome';
const isOpen = { $eq: [`$${OUTCOME}`, 'OPEN'] };
const isWon = { $eq: [`$${OUTCOME}`, 'WON'] };
const isLost = { $eq: [`$${OUTCOME}`, 'LOST'] };
const isScored = { $isNumber: '$quality.score' };
const isQualified = { $eq: ['$quality.qualification', 'QUALIFIED'] };
const isAssigned = { $or: [hasText('$assigned_user_id'), hasText('$assigned_to')] };
const hasFollowUp = { $gt: ['$next_follow_up_date', null] };
/** Still open, with a follow-up date that has passed. A lead with no date is not overdue. */
const isOverdue = (now: Date) => ({ $and: [isOpen, hasFollowUp, { $lt: ['$next_follow_up_date', now] }] });

/** At least one contact with a value in one of these fields. */
const anyContact = (fields: readonly string[]) => ({
  $gt: [
    {
      $size: {
        $filter: {
          input: { $ifNull: ['$contacts', []] },
          as: 'contact',
          cond: { $or: fields.map((field) => hasText(`$$contact.${field}`)) },
        },
      },
    },
    0,
  ],
});

const bandOfScore = { $min: [LAST_BAND, { $floor: { $divide: ['$quality.score', BAND_WIDTH] } }] };

/** Open leads by when their next follow-up is due. */
const followUpOf = (now: Date, todayEnds: Date) => ({
  $switch: {
    branches: [
      { case: { $not: [hasFollowUp] }, then: 'NONE' },
      { case: { $lt: ['$next_follow_up_date', now] }, then: 'OVERDUE' },
      { case: { $lt: ['$next_follow_up_date', todayEnds] }, then: 'TODAY' },
    ],
    default: 'UPCOMING',
  },
});

/** Open leads by how long ago they were added. */
const ageOf = (now: Date) => {
  const age = { $subtract: [now, '$created_at'] };
  return {
    $switch: {
      branches: [
        { case: { $lt: [age, 8 * DAY_MS] }, then: 'D0_7' },
        { case: { $lt: [age, 31 * DAY_MS] }, then: 'D8_30' },
        { case: { $lt: [age, 91 * DAY_MS] }, then: 'D31_90' },
      ],
      default: 'D90_PLUS',
    },
  };
};

const periodOf = (bucket: DashboardBucket, zone: string) => ({
  $dateToString: {
    format: '%Y-%m-%d',
    timezone: zone,
    date: { $dateTrunc: { date: '$created_at', unit: bucket.toLowerCase(), timezone: zone, startOfWeek: 'monday' } },
  },
});

const openOnly: PipelineStage.FacetPipelineStage = { $match: { $expr: isOpen } };

export interface FacetOptions {
  filter: Record<string, unknown>;
  outcome: PipelineStage.AddFields;
  now: Date;
  zone: string;
  bucket: DashboardBucket;
}

/** One pass over a lead collection: every figure, slice and the trend of the leads the filter picks. */
export function dashboardPipeline({ filter, outcome, now, zone, bucket }: FacetOptions): PipelineStage[] {
  return [
    { $match: filter },
    LEAD_FIELDS,
    outcome,
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              open: whenTrue(isOpen),
              won: whenTrue(isWon),
              lost: whenTrue(isLost),
              unassigned: whenTrue({ $and: [isOpen, { $not: [isAssigned] }] }),
              high_priority: whenTrue({ $and: [isOpen, { $eq: ['$priority', HIGH_PRIORITY] }] }),
              overdue: whenTrue(isOverdue(now)),
              scored: whenTrue(isScored),
              score_sum: whenTrue(isScored, '$quality.score'),
              qualified: whenTrue(isQualified),
              with_phone: whenTrue(anyContact(['mobile_number', 'whatsapp_number'])),
              with_email: whenTrue(anyContact(['email'])),
              with_instagram: whenTrue(hasText('$instagram_link')),
              with_website: whenTrue(hasText('$website')),
            },
          },
        ],
        trend: [{ $group: { _id: periodOf(bucket, zone), count: { $sum: 1 }, won: whenTrue(isWon) } }],
        stages: [tallyOf('$lead_status')],
        priorities: [tallyOf(textOf('$priority'))],
        sources: [tallyOf(textOf('$lead_source'))],
        cities: [tallyOf(textOf('$city'))],
        bands: [{ $match: { 'quality.score': { $type: 'number' } } }, tallyOf(bandOfScore)],
        follow_ups: [openOnly, tallyOf(followUpOf(now, endOfToday(now, zone)))],
        ages: [openOnly, tallyOf(ageOf(now))],
        owners: [
          { $match: { $expr: isAssigned } },
          {
            $group: {
              _id: { $cond: [hasText('$assigned_user_id'), textOf('$assigned_user_id'), textOf('$assigned_to')] },
              name: { $last: '$assigned_to' },
              total: { $sum: 1 },
              open: whenTrue(isOpen),
              won: whenTrue(isWon),
              overdue: whenTrue(isOverdue(now)),
            },
          },
        ],
      },
    },
  ];
}
