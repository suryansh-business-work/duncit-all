import { GraphQLError } from 'graphql';
import { getAppTimeZone } from '@utils/app-time';
import { CRM_LEAD_ENTITY_TYPES, PRIORITIES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { leadFilter, type FunnelInput } from '@modules/crm/leadStage/leadFunnel.service';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { outcomeStage } from '@modules/platform/analytics/entity/crmLeads.data';
import { userNames } from '@modules/platform/analytics/entity/lookups';
import { WaUserLeadModel, WA_LEADS_CONNECTION, WA_LEAD_STAGES } from '@modules/crm/whatsapp/whatsapp.model';
import { fixedSlices, foldTypes, type DashboardFacets, type Slice, type Tally, type TypeFacets } from './leadDashboard.compute';
import { bucketFor, dashboardPipeline, periodKeys, type DashboardBucket } from './leadDashboard.pipeline';

/**
 * CRM › Leads › Leads Dashboard: every CRM lead type read in one `$facet`
 * pass each, plus the WhatsApp leads (CRM › Leads › User Leads) for the
 * grand total — answered on the server, so no client downloads the leads.
 */

export interface DashboardInput extends FunnelInput {
  /** Low, Medium or High. */
  priority?: string | null;
}


type DateRange = { $gte?: Date; $lt?: Date };
type FirstLead = { created_at?: Date | null };
type FirstQuery = { sort: (s: object) => { select: (f: string) => { lean: () => Promise<FirstLead | null> } } };
type LeadReader = { findOne: (q: object) => FirstQuery; aggregate: <T>(p: object[]) => Promise<T[]> };

const reader = (type: CrmLeadEntityType) => LEAD_MODELS[type] as unknown as LeadReader;

function checkPriority(priority: string | null | undefined): string | undefined {
  const value = priority?.trim();
  if (!value) return undefined;
  if (!PRIORITIES.includes(value)) {
    throw new GraphQLError(`priority must be one of ${PRIORITIES.join(', ')}.`, {
      extensions: { code: 'BAD_USER_INPUT', reason: 'BAD_PRIORITY', field: 'priority' },
    });
  }
  return value;
}

/** WhatsApp leads carry no owner, source or priority, so a filter on one of them leaves them out. */
export const countsWhatsapp = (input: DashboardInput): boolean =>
  !input.entity_type && !input.assigned_user_id && !input.lead_source?.trim() && !input.priority?.trim();

/** The oldest lead the filter picks, where an all-time trend starts. */
async function firstLeadAt(types: readonly CrmLeadEntityType[], filter: Record<string, unknown>): Promise<Date | null> {
  const firsts = await Promise.all(types.map((type) => reader(type).findOne(filter).sort({ created_at: 1 }).select('created_at').lean()));
  const times = firsts.map((row) => row?.created_at?.getTime()).filter((time): time is number => typeof time === 'number');
  return times.length ? new Date(Math.min(...times)) : null;
}

async function trendWindow(types: readonly CrmLeadEntityType[], filter: Record<string, unknown>, now: Date) {
  const created = (filter.created_at ?? {}) as DateRange;
  const to = created.$lt ? new Date(created.$lt.getTime() - 1) : now;
  const from = created.$gte ?? (await firstLeadAt(types, filter)) ?? to;
  return { from, to, bucket: bucketFor(from, to) };
}

async function whatsappBlock(filter: Record<string, unknown>) {
  const q: Record<string, unknown> = { connection_key: WA_LEADS_CONNECTION };
  if (filter.created_at) q.created_at = filter.created_at;
  if (filter.city) q.city = filter.city;
  // A $facet always answers exactly one row.
  const [row] = await WaUserLeadModel.aggregate<{ total: Array<{ n: number }>; replied: Array<{ n: number }>; stages: Tally[] }>([
    { $match: q },
    {
      $facet: {
        total: [{ $count: 'n' }],
        replied: [{ $match: { has_replied: true } }, { $count: 'n' }],
        stages: [{ $group: { _id: '$stage', count: { $sum: 1 } } }],
      },
    },
  ]);
  const stages: Slice[] = fixedSlices(WA_LEAD_STAGES, row.stages);
  const countOf = (key: string) => fixedSlices([key], row.stages)[0].count;
  return {
    total: row.total[0]?.n ?? 0,
    replied: row.replied[0]?.n ?? 0,
    converted: countOf('CONVERTED'),
    not_interested: countOf('NOT_INTERESTED'),
    by_stage: stages,
  };
}

async function readType(type: CrmLeadEntityType, filter: Record<string, unknown>, now: Date, zone: string, bucket: DashboardBucket): Promise<TypeFacets> {
  const [stages, outcomes] = await Promise.all([leadStageService.list(type), leadStageService.outcomeNames(type)]);
  const [facets] = await reader(type).aggregate<DashboardFacets>(dashboardPipeline({ filter, outcome: outcomeStage(outcomes), now, zone, bucket }));
  return { type, stages, facets };
}

export const leadDashboardService = {
  async dashboard(input: DashboardInput, now = new Date()) {
    const priority = checkPriority(input.priority);
    const filter = leadFilter(input);
    if (priority) filter.priority = priority;
    const zone = getAppTimeZone();
    const types = input.entity_type ? [input.entity_type] : [...CRM_LEAD_ENTITY_TYPES];
    const window = await trendWindow(types, filter, now);
    const [read, whatsapp] = await Promise.all([
      Promise.all(types.map((type) => readType(type, filter, now, zone, window.bucket))),
      countsWhatsapp(input) ? whatsappBlock(filter) : Promise.resolve(null),
    ]);
    const ownerIds = read.flatMap((item) => item.facets.owners.map((owner) => owner._id));
    const report = foldTypes(read, periodKeys(window.from, window.to, window.bucket, zone), await userNames(ownerIds));
    return {
      entity_type: input.entity_type ?? null,
      grand_total: report.totals.total + (whatsapp?.total ?? 0),
      whatsapp,
      trend_bucket: window.bucket,
      ...report,
      generated_at: now.toISOString(),
    };
  },
};
