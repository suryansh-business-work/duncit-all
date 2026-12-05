import { fromZonedTime } from 'date-fns-tz';
import { getAppTimeZone } from '@utils/app-time';
import { escapeRegexLiteral } from '@utils/vet-regex';
import { inSequence } from '@utils/in-sequence';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { TableChangeLogModel } from '@modules/platform/tableChangeLog/tableChangeLog.model';
import { computeFunnel, type FunnelLead, type FunnelResult, type FunnelTransition } from './leadFunnel.compute';
import { mergeFunnels } from './leadFunnel.merge';
import { leadStageService } from './leadStage.service';

/** Leads one funnel reads per type; past it the funnel says it is partial. */
export const MAX_FUNNEL_LEADS = 50_000;
const HISTORY_CHUNK = 5_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface FunnelInput {
  /** One lead type; left out for every type folded into one funnel. */
  entity_type?: CrmLeadEntityType | null;
  /** Leads created on or after this day (yyyy-MM-dd, in the admin's time zone). */
  from?: string | null;
  /** Leads created on or before this day. */
  to?: string | null;
  assigned_user_id?: string | null;
  lead_source?: string | null;
  city?: string | null;
}

export interface FunnelTypeSummary {
  entity_type: CrmLeadEntityType;
  leads: number;
  open: number;
  won: number;
  lost: number;
  conversion_rate: number | null;
  truncated: boolean;
}

export interface FunnelReport extends FunnelResult {
  entity_type: CrmLeadEntityType | null;
  by_type: FunnelTypeSummary[];
  truncated: boolean;
  generated_at: string;
}

type LeadRow = { _id: unknown; lead_status?: string | null; created_at?: Date | null };
type LeadModel = {
  collection: { collectionName: string };
  find: (q: object) => { select: (f: string) => { sort: (s: object) => { limit: (n: number) => { lean: () => Promise<LeadRow[]> } } } };
};

function dayStart(value: string, field: string, addDays = 0): Date {
  if (!DAY.test(value)) throw leadStageService.stageError(`${field} must be a day written yyyy-MM-dd.`, 'BAD_DATE', { field });
  const start = fromZonedTime(`${value}T00:00:00`, getAppTimeZone());
  if (Number.isNaN(start.getTime())) throw leadStageService.stageError(`${field} is not a real day.`, 'BAD_DATE', { field });
  return new Date(start.getTime() + addDays * 86_400_000);
}

/** The Mongo filter every lead type is read with. */
export function leadFilter(input: FunnelInput): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  const created: Record<string, Date> = {};
  if (input.from) created.$gte = dayStart(input.from, 'from');
  if (input.to) created.$lt = dayStart(input.to, 'to', 1);
  if (created.$gte && created.$lt && created.$gte >= created.$lt) {
    throw leadStageService.stageError('from must be on or before to.', 'BAD_DATE', { field: 'from' });
  }
  if (Object.keys(created).length) q.created_at = created;
  if (input.assigned_user_id) q.assigned_user_id = input.assigned_user_id;
  if (input.lead_source?.trim()) q.lead_source = input.lead_source.trim();
  if (input.city?.trim()) q.city = new RegExp(`^${escapeRegexLiteral(input.city.trim())}$`, 'i');
  return q;
}

async function historyOf(collection: string, ids: string[]): Promise<FunnelTransition[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += HISTORY_CHUNK) chunks.push(ids.slice(i, i + HISTORY_CHUNK));
  // One chunk at a time, as before: a 50,000-lead funnel is a few hundred reads, not a burst of them.
  const pages = await inSequence(chunks, async (chunk) =>
    await TableChangeLogModel.find({ collection_name: collection, doc_id: { $in: chunk }, field: 'lead_status', action: 'UPDATE' })
      .select('doc_id old_value new_value created_at')
      .lean<{ doc_id: string; old_value: string; new_value: string; created_at: Date }[]>(),
  );
  return pages.flat().map((r) => ({ lead_id: r.doc_id, from: r.old_value, to: r.new_value, at: r.created_at }));
}

async function typeFunnel(entityType: CrmLeadEntityType, filter: Record<string, unknown>, now: Date) {
  const model = LEAD_MODELS[entityType] as unknown as LeadModel;
  const rows = await model.find(filter).select('_id lead_status created_at').sort({ created_at: -1 }).limit(MAX_FUNNEL_LEADS + 1).lean();
  const truncated = rows.length > MAX_FUNNEL_LEADS;
  const leads: FunnelLead[] = rows.slice(0, MAX_FUNNEL_LEADS).map((r) => ({ id: String(r._id), status: r.lead_status ?? '', created_at: r.created_at ?? now }));
  const [stages, history] = await Promise.all([
    leadStageService.list(entityType),
    historyOf(model.collection.collectionName, leads.map((l) => l.id)),
  ]);
  return { entityType, truncated, result: computeFunnel(stages, leads, history, now) };
}

export const leadFunnelService = {
  async funnel(input: FunnelInput, now = new Date()): Promise<FunnelReport> {
    const filter = leadFilter(input);
    const types = input.entity_type ? [input.entity_type] : [...CRM_LEAD_ENTITY_TYPES];
    const parts = await Promise.all(types.map((type) => typeFunnel(type, filter, now)));
    const result = parts.length === 1 ? parts[0].result : mergeFunnels(parts.map((p) => p.result));
    return {
      ...result,
      entity_type: input.entity_type ?? null,
      by_type: parts.map(({ entityType, truncated, result: r }) => ({
        entity_type: entityType,
        leads: r.totals.leads,
        open: r.totals.open,
        won: r.totals.won,
        lost: r.totals.lost,
        conversion_rate: r.totals.conversion_rate,
        truncated,
      })),
      truncated: parts.some((p) => p.truncated),
      generated_at: now.toISOString(),
    };
  },
};
