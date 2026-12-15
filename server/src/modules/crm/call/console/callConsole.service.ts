import type { Types } from 'mongoose';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { communicationLogService, pubDoc } from '@modules/crm/communicationLog/communicationLog.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { CallProvider } from '../call.provider';
import { CallEventModel } from '../events/callEvent.model';
import { vobizBalance, vobizCdr, vobizCdrPage, vobizLiveStatus, vobizPricing, type VobizCdr } from '../vobiz/vobiz.api';
import { missingVobizFields, vobizAuth, vobizCallSettings } from '../vobiz/vobiz.config';
import { COST_RETRY_DELAYS_MS, syncVobizCost } from '../vobiz/vobiz.lifecycle';

const DAY_MS = 86_400_000;
const MAX_DAYS = 366;
const PLACED_MODES = ['PORTAL', 'AI'];

const CALL_TABLE: TableEntityConfig = {
  searchFields: ['contact_value', 'contact_name', 'subject', 'external_id'],
  sortFields: {
    created_at: 'created_at',
    status: 'status',
    duration_seconds: 'duration_seconds',
    contact_name: 'contact_name',
    cost_amount: 'metadata.cost.amount',
  },
  filterFields: {
    status: { type: 'enum' },
    entity_type: { type: 'enum' },
    mode: { path: 'metadata.mode', type: 'enum' },
    direction: { type: 'enum' },
    call_purpose: { path: 'metadata.purpose', type: 'enum' },
    created_by: { type: 'string' },
    created_at: { type: 'date' },
    duration_seconds: { type: 'number' },
  },
  defaultSort: { created_at: -1 },
};

/** The calls one carrier placed. Logs from before Vobiz carry no provider: they are Twilio's. */
export function providerFilter(provider: CallProvider | null | undefined): Record<string, unknown> {
  if (provider === 'VOBIZ') return { 'metadata.provider': 'VOBIZ' };
  if (provider === 'TWILIO') return { 'metadata.provider': { $ne: 'VOBIZ' }, 'metadata.mode': { $in: PLACED_MODES } };
  return {};
}

export async function callLogsTable(query: TableQueryInput | null | undefined, provider?: CallProvider | null) {
  const { docs, total, page, page_size } = await runTableQuery(CommunicationLogModel, { type: 'CALL', ...providerFilter(provider) }, query, CALL_TABLE, {
    projection: { body: 0 },
  });
  return { rows: docs.map((d) => pubDoc(d as { toObject(): unknown })), total, page, page_size };
}

interface ProviderGroup {
  _id: CallProvider;
  calls: number;
  answered: number;
  failed: number;
  ai_calls: number;
  talk_seconds: number;
  cost: number;
  costed_calls: number;
  costed_answered: number;
  answered_cost: number;
  currency: string | null;
}

const clampDays = (days: number | null | undefined) => Math.min(Math.max(Math.trunc(days ?? 30) || 30, 1), MAX_DAYS);

async function providerStats(from: Date) {
  const isNumber = { $isNumber: '$metadata.cost.amount' };
  const answered = { $eq: ['$status', 'COMPLETED'] };
  const groups = await CommunicationLogModel.aggregate<ProviderGroup>([
    { $match: { type: 'CALL', created_at: { $gte: from }, 'metadata.mode': { $in: PLACED_MODES } } },
    {
      $group: {
        _id: { $cond: [{ $eq: ['$metadata.provider', 'VOBIZ'] }, 'VOBIZ', 'TWILIO'] },
        calls: { $sum: 1 },
        answered: { $sum: { $cond: [answered, 1, 0] } },
        failed: { $sum: { $cond: [{ $in: ['$status', ['FAILED', 'BUSY', 'NO_ANSWER']] }, 1, 0] } },
        ai_calls: { $sum: { $cond: [{ $eq: ['$metadata.mode', 'AI'] }, 1, 0] } },
        talk_seconds: { $sum: '$duration_seconds' },
        cost: { $sum: { $cond: [isNumber, '$metadata.cost.amount', 0] } },
        costed_calls: { $sum: { $cond: [isNumber, 1, 0] } },
        costed_answered: { $sum: { $cond: [{ $and: [isNumber, answered] }, 1, 0] } },
        answered_cost: { $sum: { $cond: [{ $and: [isNumber, answered] }, '$metadata.cost.amount', 0] } },
        currency: { $max: '$metadata.cost.currency' },
      },
    },
  ]);
  return (['TWILIO', 'VOBIZ'] as const).map((provider) => {
    const g = groups.find((row) => row._id === provider);
    return {
      provider,
      calls: g?.calls ?? 0,
      answered: g?.answered ?? 0,
      failed: g?.failed ?? 0,
      ai_calls: g?.ai_calls ?? 0,
      talk_seconds: g?.talk_seconds ?? 0,
      cost: g?.cost ?? 0,
      currency: g?.currency ?? '',
      costed_calls: g?.costed_calls ?? 0,
      avg_cost_per_call: g?.costed_answered ? g.answered_cost / g.costed_answered : null,
    };
  });
}

interface LatencyRow {
  turns: number;
  avg_stt_ms: number | null;
  avg_llm_first_token_ms: number | null;
  avg_tts_first_audio_ms: number | null;
  avg_total_ms: number | null;
}

async function latencyStats(from: Date) {
  const match = { kind: 'AI_TURN', created_at: { $gte: from } };
  const [row] = await CallEventModel.aggregate<LatencyRow>([
    { $match: match },
    {
      $group: {
        _id: null,
        turns: { $sum: 1 },
        avg_stt_ms: { $avg: '$latency.stt_ms' },
        avg_llm_first_token_ms: { $avg: '$latency.llm_first_token_ms' },
        avg_tts_first_audio_ms: { $avg: '$latency.tts_first_audio_ms' },
        avg_total_ms: { $avg: '$latency.total_ms' },
      },
    },
  ]);
  const timed = { ...match, 'latency.total_ms': { $type: 'number' } };
  const count = await CallEventModel.countDocuments(timed);
  const p95 = count
    ? await CallEventModel.findOne(timed, { 'latency.total_ms': 1 })
        .sort({ 'latency.total_ms': 1 })
        .skip(Math.min(count - 1, Math.floor(count * 0.95)))
        .lean<{ latency?: { total_ms?: number | null } }>()
    : null;
  return {
    turns: row?.turns ?? 0,
    avg_stt_ms: row?.avg_stt_ms ?? null,
    avg_llm_first_token_ms: row?.avg_llm_first_token_ms ?? null,
    avg_tts_first_audio_ms: row?.avg_tts_first_audio_ms ?? null,
    avg_total_ms: row?.avg_total_ms ?? null,
    p95_total_ms: p95?.latency?.total_ms ?? null,
  };
}

export async function callStats(days: number | null | undefined) {
  const to = new Date();
  const from = new Date(to.getTime() - clampDays(days) * DAY_MS);
  const [providers, ai_latency] = await Promise.all([providerStats(from), latencyStats(from)]);
  return { from: from.toISOString(), to: to.toISOString(), providers, ai_latency };
}

const EMPTY_ACCOUNT = {
  balance: null,
  available_balance: null,
  reserved: null,
  promotional_balance: null,
  credit_limit: null,
  postpaid: false,
  low_balance_threshold: null,
  low_balance: false,
  rate_per_minute: null,
  billing_increment_seconds: null,
  minimum_duration_seconds: null,
};

export async function vobizAccount() {
  const [auth, missing, settings] = await Promise.all([vobizAuth(), missingVobizFields(), vobizCallSettings()]);
  const base = { configured: missing.length === 0, missing, currency: settings.currency };
  if (!auth) return { ...base, ...EMPTY_ACCOUNT, error: 'Vobiz is not configured: set its Auth ID and Auth Token in the Tech portal.' };
  const [balance, pricing] = await Promise.all([vobizBalance(auth, settings.currency), vobizPricing(auth).catch(() => null)]);
  const prices = {
    rate_per_minute: pricing?.ratePerMinute ?? null,
    billing_increment_seconds: pricing?.billingIncrementSeconds ?? null,
    minimum_duration_seconds: pricing?.minimumDurationSeconds ?? null,
  };
  if (!balance.ok) return { ...base, ...EMPTY_ACCOUNT, ...prices, error: balance.message };
  const b = balance.balance;
  return {
    ...base,
    currency: b.currency,
    balance: b.balance,
    available_balance: b.available,
    reserved: b.reserved,
    promotional_balance: b.promotional,
    credit_limit: b.creditLimit,
    postpaid: b.postpaid,
    low_balance_threshold: b.lowBalanceThreshold,
    low_balance: b.lowBalanceThreshold != null && b.available <= b.lowBalanceThreshold,
    ...prices,
    error: '',
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const toRecord = (cdr: VobizCdr, logIds: Map<string, string>) => ({
  uuid: cdr.uuid,
  from: cdr.from,
  to: cdr.to,
  direction: cdr.direction,
  duration: Math.round(cdr.duration),
  billsec: Math.round(cdr.billsec),
  total_cost: cdr.totalCost,
  streaming_cost: cdr.streamingCost,
  currency: cdr.currency,
  hangup_cause: cdr.hangupCause,
  hangup_source: cdr.hangupSource,
  answered_at: cdr.answeredAt,
  started_at: cdr.startedAt,
  ended_at: cdr.endedAt,
  log_id: logIds.get(cdr.uuid) ?? null,
});

type RecordArgs = { page?: number | null; per_page?: number | null; start_date?: string | null; end_date?: string | null; from_number?: string | null; to_number?: string | null };

export async function vobizCallRecords(args: RecordArgs) {
  const page = Math.max(Math.trunc(args.page ?? 1) || 1, 1);
  const perPage = Math.min(Math.max(Math.trunc(args.per_page ?? 25) || 25, 1), 100);
  const emptySummary = { total_calls: 0, answered_calls: 0, total_cost: 0, billable_seconds: 0, duration_seconds: 0 };
  const empty = (error: string) => ({ rows: [], total: 0, page, per_page: perPage, summary: emptySummary, error });
  const auth = await vobizAuth();
  if (!auth) return empty('Vobiz is not configured: set its Auth ID and Auth Token in the Tech portal.');
  const bothDates = DATE.test(args.start_date ?? '') && DATE.test(args.end_date ?? '');
  const res = await vobizCdrPage(auth, {
    page,
    perPage,
    startDate: bothDates ? args.start_date : null,
    endDate: bothDates ? args.end_date : null,
    fromNumber: args.from_number?.trim() || null,
    toNumber: args.to_number?.trim() || null,
  });
  if (!res.ok) return empty(res.message);
  const logIds = await logIdsFor(res.page.rows.map((r) => r.uuid).filter(Boolean));
  const s = res.page.summary;
  return {
    rows: res.page.rows.map((cdr) => toRecord(cdr, logIds)),
    total: res.page.total,
    page,
    per_page: perPage,
    summary: {
      total_calls: s.totalCalls,
      answered_calls: s.answeredCalls,
      total_cost: s.totalCost,
      billable_seconds: Math.round(s.billableSeconds),
      duration_seconds: Math.round(s.durationSeconds),
    },
    error: '',
  };
}

/** A CallUUID as Vobiz writes it: letters, digits and hyphens. */
const CALL_UUID = /^[A-Za-z0-9-]{8,64}$/;

async function logIdsFor(uuids: string[]): Promise<Map<string, string>> {
  const logs = uuids.length
    ? await CommunicationLogModel.find({ external_id: { $in: uuids }, 'metadata.provider': 'VOBIZ' }, { external_id: 1 }).lean<{ _id: Types.ObjectId; external_id: string }[]>()
    : [];
  return new Map(logs.map((l) => [l.external_id, String(l._id)]));
}

/** One call's record from Vobiz, or null when the uuid is malformed, Vobiz is not set up or it has no record yet. */
export async function vobizCallRecord(callUuid: string) {
  const uuid = callUuid.trim();
  const auth = CALL_UUID.test(uuid) ? await vobizAuth() : null;
  const cdr = auth ? await vobizCdr(auth, uuid) : null;
  return cdr ? toRecord(cdr, await logIdsFor([cdr.uuid])) : null;
}

export async function vobizLiveCallStatus(callUuid: string): Promise<string | null> {
  const uuid = callUuid.trim();
  const auth = CALL_UUID.test(uuid) ? await vobizAuth() : null;
  return auth ? vobizLiveStatus(auth, uuid) : null;
}

/** Read one call's cost again, once, without scheduling more tries. */
export async function refreshCallCost(logId: string) {
  await syncVobizCost(logId, COST_RETRY_DELAYS_MS.length);
  return communicationLogService.get(logId);
}
