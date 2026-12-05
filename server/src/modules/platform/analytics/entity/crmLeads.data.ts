import type { PipelineStage } from 'mongoose';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { LeadCandidateModel, type CandidateStatus } from '@modules/crm/leadResearch/leadResearch.model';
import { leadMemberFilter } from '@modules/crm/leadUserMatch/leadUserMatch';
import { WaUserLeadModel, WA_LEADS_CONNECTION } from '@modules/crm/whatsapp/whatsapp.model';
import { dayKeyExpr, inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, whenTrue, type CountRow, type PeriodDayKey, type Tally } from './aggregates';
import { total } from './shapes';

/**
 * What the CRM Leads analytics page reads: the five lead collections, one
 * `$facet` pass each, and the Lead Research queue. A lead is won when it stands
 * on the Won stage, the rule the CRM dashboard uses. The CRM keeps no date for
 * that, so conversion is read on the leads added in a period.
 */

const HIGH_PRIORITY = 'High';
/** Scores fall into the five 20-point bands of CRM > Quality Analytics; 100 belongs to the last one. */
const BAND_WIDTH = 20;
const LAST_BAND = 4;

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
    'quality.score': 1,
    'quality.qualification': 1,
  },
};

const textOf = (field: string) => ({ $ifNull: [`$${field}`, ''] });
const hasText = (field: string) => ({ $gt: [textOf(field), ''] });

/** Set per lead type from its Won and Lost stages (outcomeStage); anything else, an old status included, is open. */
const OUTCOME = 'lead_outcome';
const isOpen = { $eq: [`$${OUTCOME}`, 'OPEN'] };
const isWon = { $eq: [`$${OUTCOME}`, 'WON'] };

/** Tags each lead with the outcome of the stage it stands on, under its own type's stage names. */
export function outcomeStage(names: { won: readonly string[]; lost: readonly string[] }): PipelineStage.AddFields {
  return {
    $addFields: {
      [OUTCOME]: {
        // Won, else Lost, else Open: nested $cond in its array form, so no object carries a `then` key.
        $cond: [{ $in: ['$lead_status', names.won] }, 'WON', { $cond: [{ $in: ['$lead_status', names.lost] }, 'LOST', 'OPEN'] }],
      },
    },
  };
}
const isScored = { $isNumber: '$quality.score' };
const isQualified = { $eq: ['$quality.qualification', 'QUALIFIED'] };
const isAssigned = { $or: [hasText('assigned_user_id'), hasText('assigned_to')] };

/** Still open, with a follow-up date that has passed. A lead with no date is not late. */
const isLate = (now: Date) => ({
  $and: [isOpen, { $gt: ['$next_follow_up_date', null] }, { $lt: ['$next_follow_up_date', now] }],
});

export interface LeadDay {
  _id: PeriodDayKey;
  leads: number;
  won: number;
  scored: number;
  score_sum: number;
  qualified: number;
}

export interface LeadLive {
  open: number;
  unassigned: number;
  high_priority: number;
  late: number;
}

/** A CRM team member's leads. Leads that only name an owner in older free text are filed under that text. */
export interface LeadOwner {
  _id: string;
  name: string;
  added: number;
  open: number;
  won: number;
  late: number;
}

export interface LeadFacets {
  days: LeadDay[];
  cities: Tally[];
  sources: Tally[];
  statuses: Tally[];
  bands: Array<{ _id: number; count: number }>;
  owners: LeadOwner[];
  live: LeadLive[];
}

const addedIn = (window: AnalyticsWindow): PipelineStage.Match => ({
  $match: { created_at: inRange(window.from, window.to) },
});

const addedPerDay = (window: AnalyticsWindow): PipelineStage.FacetPipelineStage[] => [
  { $match: inEitherPeriod('created_at', window) },
  {
    $group: {
      _id: { day: dayKeyExpr('created_at', window.zone), current: { $gte: ['$created_at', window.from] } },
      leads: { $sum: 1 },
      won: whenTrue(isWon),
      scored: whenTrue(isScored),
      score_sum: { $sum: '$quality.score' },
      qualified: whenTrue(isQualified),
    },
  },
];

const perOwner = (window: AnalyticsWindow, now: Date): PipelineStage.FacetPipelineStage[] => [
  { $match: { $expr: isAssigned } },
  {
    $group: {
      _id: { $cond: [hasText('assigned_user_id'), '$assigned_user_id', '$assigned_to'] },
      name: { $last: '$assigned_to' },
      added: whenTrue({ $and: [{ $gte: ['$created_at', window.from] }, { $lt: ['$created_at', window.to] }] }),
      open: whenTrue(isOpen),
      won: whenTrue(isWon),
      late: whenTrue(isLate(now)),
    },
  },
];

const bandOfScore = { $min: [LAST_BAND, { $floor: { $divide: ['$quality.score', BAND_WIDTH] } }] };

const facetsOf = (window: AnalyticsWindow, now: Date, outcome: PipelineStage.AddFields): PipelineStage[] => [
  LEAD_FIELDS,
  outcome,
  {
    $facet: {
      days: addedPerDay(window),
      cities: [addedIn(window), tallyOf(textOf('city'))],
      sources: [addedIn(window), tallyOf(textOf('lead_source'))],
      statuses: [tallyOf('$lead_status')],
      bands: [{ $match: { 'quality.score': { $type: 'number' } } }, tallyOf(bandOfScore)],
      owners: perOwner(window, now),
      live: [
        {
          $group: {
            _id: null,
            open: whenTrue(isOpen),
            unassigned: whenTrue({ $and: [isOpen, { $not: [isAssigned] }] }),
            high_priority: whenTrue({ $and: [isOpen, { $eq: ['$priority', HIGH_PRIORITY] }] }),
            late: whenTrue(isLate(now)),
          },
        },
      ],
    },
  },
];

/** The same read of every lead collection, each answered under its own type. */
export function eachLeadCollection<Row>(
  pipeline: PipelineStage[]
): Promise<Array<{ type: CrmLeadEntityType; rows: Row[] }>> {
  return Promise.all(
    CRM_LEAD_ENTITY_TYPES.map(async (type) => ({ type, rows: await LEAD_MODELS[type].aggregate<Row>(pipeline) }))
  );
}

export interface LeadCollection extends LeadFacets {
  type: CrmLeadEntityType;
}

export async function loadLeads(window: AnalyticsWindow, now: Date): Promise<LeadCollection[]> {
  const collections = await Promise.all(
    CRM_LEAD_ENTITY_TYPES.map(async (type) => {
      const outcome = outcomeStage(await leadStageService.outcomeNames(type));
      return { type, rows: await LEAD_MODELS[type].aggregate<LeadFacets>(facetsOf(window, now, outcome)) };
    }),
  );
  return collections.flatMap(({ type, rows }) => rows.map((facets) => ({ type, ...facets })));
}

/** One row per owner, summed across the five lead types. */
export function mergeOwners(rows: readonly LeadOwner[]): LeadOwner[] {
  const owners = new Map<string, LeadOwner>();
  for (const row of rows) {
    const known = owners.get(row._id) ?? { ...row, added: 0, open: 0, won: 0, late: 0 };
    owners.set(row._id, {
      ...known,
      added: known.added + row.added,
      open: known.open + row.open,
      won: known.won + row.won,
      late: known.late + row.late,
    });
  }
  return [...owners.values()];
}

/** Leads whose contacts hold an email or phone number of a Duncit account, by the CRM's own rule. */
export async function countLeadsOnDuncit(): Promise<number> {
  const counts = await Promise.all(
    CRM_LEAD_ENTITY_TYPES.map(async (type) =>
      LEAD_MODELS[type].countDocuments(await leadMemberFilter(LEAD_MODELS[type], {}))
    )
  );
  return total(counts);
}

/* --------------------------- lead research --------------------------- */

export interface DecisionDay {
  _id: PeriodDayKey;
  added: number;
  rejected: number;
}

const decidedAs = (status: CandidateStatus) => whenTrue({ $eq: ['$status', status] });

/** Researched candidates: found by day, decided by day, where this period's stand, and how many wait for review. */
export async function loadResearch(window: AnalyticsWindow) {
  const [found, decided, statuses, waiting] = await Promise.all([
    LeadCandidateModel.aggregate<CountRow>(perDay('created_at', window)),
    LeadCandidateModel.aggregate<DecisionDay>([
      { $match: { status: { $in: ['ADDED', 'REJECTED'] } } },
      ...perDay('decided_at', window, { added: decidedAs('ADDED'), rejected: decidedAs('REJECTED') }),
    ]),
    LeadCandidateModel.aggregate<Tally>([addedIn(window), tallyOf('$status')]),
    LeadCandidateModel.countDocuments({ status: 'NEW' }),
  ]);
  return { found, decided, statuses, waiting };
}

/** The WhatsApp leads (CRM › Leads › User Leads), counted into the all-time lead total. */
export const countWhatsappLeads = (): Promise<number> => WaUserLeadModel.countDocuments({ connection_key: WA_LEADS_CONNECTION });
