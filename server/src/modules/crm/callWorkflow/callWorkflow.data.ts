import { Types } from 'mongoose';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { activeStaffByIds } from '@modules/crm/crmUser/crmUser.service';
import { leadStatusService } from '@modules/crm/leadStage/leadStage.status';
import { CALL_WORKFLOW_LIMITS, type CallWorkflowDataSource } from './callWorkflow.constants';

/**
 * The live data a call workflow may read, one source at a time. Each source
 * is an allow-list of fields: contact numbers and emails, GST numbers, bank or
 * ID details, assignees' accounts and anything else not named here never
 * reach the model.
 */

export interface CallLeadContext {
  entity_type: CrmLeadEntityType;
  lead_id: string;
  /** The CRM user the AI acts for: the call's owner, or the person previewing. */
  agent_id: string;
  /** The call being made, left out of "previous calls". */
  log_id?: string | null;
}

export type SourceValue = Record<string, unknown>;

const COMMON_FIELDS = ['city', 'area', 'lead_source', 'priority', 'tags', 'lead_status', 'next_follow_up_date'];

const TYPE_FIELDS: Record<CrmLeadEntityType, readonly string[]> = {
  VENUE_LEAD: ['venue_types', 'capacity_min', 'capacity_max', 'space_type', 'event_suitability', 'available_days', 'pricing_models', 'expected_charges', 'amenities'],
  HOST_LEAD: ['host_type', 'organization_name', 'interests', 'expected_audience_size', 'frequency', 'budget_range', 'need_venue', 'community_size', 'previous_events_hosted'],
  ECOMM_LEAD: ['brand_name', 'business_type', 'product_categories', 'catalog_size', 'price_range', 'fulfilment_mode', 'monthly_orders'],
  CREATOR_LEAD: ['handle', 'primary_platform', 'niches', 'followers_count', 'collaboration_types'],
  COMMUNITY_LEAD: ['community_type', 'platform', 'member_count', 'meetup_frequency', 'interests', 'partnership_interests'],
};

const MAX_SUMMARY = 600;
const MAX_NOTE = 400;
const MAX_LEAD_NOTES = 1000;
/** The newest activity entries read to find the latest notes. */
const ACTIVITY_WINDOW = 50;

const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : value ?? null);
const isEmptyValue = (value: unknown) => value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
const notFound: SourceValue = { found: false };

async function leadDoc(ctx: CallLeadContext, fields: readonly string[]): Promise<Record<string, unknown> | null> {
  if (!Types.ObjectId.isValid(ctx.lead_id)) return null;
  const projection: Record<string, unknown> = Object.fromEntries(fields.map((field) => [field, 1]));
  return LEAD_MODELS[ctx.entity_type].collection.findOne({ _id: new Types.ObjectId(ctx.lead_id) }, { projection });
}

async function leadProfile(ctx: CallLeadContext): Promise<SourceValue> {
  const nameField = LEAD_NAME_FIELDS[ctx.entity_type];
  const fields = [nameField, ...COMMON_FIELDS, ...TYPE_FIELDS[ctx.entity_type]];
  const doc = await leadDoc(ctx, fields);
  if (!doc) return notFound;
  const out: SourceValue = { found: true, lead_type: ctx.entity_type, name: doc[nameField] };
  for (const field of fields.slice(1)) {
    const value = iso(doc[field]);
    if (!isEmptyValue(value)) out[field] = value;
  }
  return out;
}

async function leadStage(ctx: CallLeadContext): Promise<SourceValue> {
  if (!Types.ObjectId.isValid(ctx.lead_id)) return notFound;
  try {
    const state = await leadStatusService.state(ctx.entity_type, ctx.lead_id);
    return { found: true, lead_status: state.lead_status, can_move_to: state.stages.filter((s) => s.allowed).map((s) => s.name) };
  } catch {
    return notFound;
  }
}

interface CallRow {
  created_at?: Date;
  direction?: string;
  status?: string;
  duration_seconds?: number;
  metadata?: { mode?: string } | null;
  summary?: { text?: string; outcome?: string; sentiment?: string | null; key_points?: string[]; follow_ups?: string[] } | null;
}

async function previousCalls(ctx: CallLeadContext): Promise<SourceValue> {
  if (!Types.ObjectId.isValid(ctx.lead_id)) return notFound;
  const filter: Record<string, unknown> = { type: 'CALL', entity_type: ctx.entity_type, entity_id: new Types.ObjectId(ctx.lead_id) };
  if (ctx.log_id && Types.ObjectId.isValid(ctx.log_id)) filter._id = { $ne: new Types.ObjectId(ctx.log_id) };
  const rows = await CommunicationLogModel.find(filter)
    .sort({ created_at: -1 })
    .limit(CALL_WORKFLOW_LIMITS.previous_calls)
    .select('created_at direction status duration_seconds metadata.mode summary.text summary.outcome summary.sentiment summary.key_points summary.follow_ups')
    .lean<CallRow[]>();
  return {
    found: true,
    calls: rows.map((row) => ({
      at: iso(row.created_at),
      direction: row.direction ?? 'OUTBOUND',
      status: row.status ?? '',
      duration_seconds: row.duration_seconds ?? 0,
      mode: row.metadata?.mode ?? '',
      summary: clip(row.summary?.text, MAX_SUMMARY),
      outcome: row.summary?.outcome ?? '',
      sentiment: row.summary?.sentiment ?? null,
      key_points: (row.summary?.key_points ?? []).slice(0, 5),
      follow_ups: (row.summary?.follow_ups ?? []).slice(0, 5),
    })),
  };
}

interface ActivityRow {
  type?: string;
  summary?: string;
  body_text?: string;
  created_at?: Date;
  deleted_at?: Date | null;
}

async function notes(ctx: CallLeadContext): Promise<SourceValue> {
  if (!Types.ObjectId.isValid(ctx.lead_id)) return notFound;
  const doc = await LEAD_MODELS[ctx.entity_type].collection.findOne(
    { _id: new Types.ObjectId(ctx.lead_id) },
    { projection: { notes: 1, remarks: 1, activity_log: { $slice: -ACTIVITY_WINDOW } } }
  );
  if (!doc) return notFound;
  const log = (doc.activity_log ?? []) as ActivityRow[];
  const recent = log
    .filter((entry) => entry.type === 'NOTE' && !entry.deleted_at)
    .slice(-CALL_WORKFLOW_LIMITS.recent_notes)
    .reverse()
    .map((entry) => ({ at: iso(entry.created_at), summary: entry.summary ?? '', text: clip(entry.body_text, MAX_NOTE) }));
  return { found: true, lead_notes: clip(doc.notes || doc.remarks, MAX_LEAD_NOTES), recent_notes: recent };
}

async function agentProfile(ctx: CallLeadContext): Promise<SourceValue> {
  const staff = (await activeStaffByIds([ctx.agent_id])).get(ctx.agent_id.toLowerCase());
  return staff ? { found: true, name: staff.name } : notFound;
}

const READERS: Record<CallWorkflowDataSource, (ctx: CallLeadContext) => Promise<SourceValue>> = {
  lead_profile: leadProfile,
  previous_calls: previousCalls,
  lead_stage: leadStage,
  notes,
  agent_profile: agentProfile,
};

/** One source's live value. */
export function readSource(source: CallWorkflowDataSource, ctx: CallLeadContext): Promise<SourceValue> {
  return READERS[source](ctx);
}

/** Several sources at once, in the order asked. */
export async function readSources(sources: readonly CallWorkflowDataSource[], ctx: CallLeadContext): Promise<{ source: CallWorkflowDataSource; value: SourceValue }[]> {
  const values = await Promise.all(sources.map((source) => readSource(source, ctx)));
  return sources.map((source, index) => ({ source, value: values[index] }));
}
