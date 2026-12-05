import mongoose, { type FilterQuery, type Model, type Types } from 'mongoose';
import { logs } from '@observability/log';
import {
  AisensyApiLogModel,
  AisensyWebhookLogModel,
  type AisensyApiLogDoc,
  type AisensyWebhookLogDoc,
  type AisensyWebhookResult,
  type WebhookProcessingStatus,
} from './aisensy.logs.model';
import { urlPath, webhookIds, type CorrelationIds } from './aisensy.logs.ops';
import { redactForLog } from './aisensy.redact';

/**
 * Writing and reading the AiSensy API and webhook logs.
 *
 * A write must never fail or slow the call it records: it is deferred past the
 * current turn of the event loop, every error is caught and reported through
 * the server log, and nothing is written while the database is not connected
 * (a queued write would only pile up in memory behind an outage). The promise
 * each write returns resolves to the saved row id (null when not stored) and
 * never rejects — callers do
 * not wait for it; tests do.
 */

/** One HTTP call to AiSensy, as its caller saw it. Bodies arrive raw and are redacted here. */
export interface AisensyApiCall extends CorrelationIds {
  operation: string;
  method: string;
  /** The full URL; only its path is stored. */
  url: string;
  status_code?: number | null;
  duration_ms: number;
  ok: boolean;
  error?: string;
  request?: unknown;
  response?: unknown;
  actor_id?: string | null;
  account?: string | null;
}

/** One post AiSensy made to the server. The payload arrives raw and is redacted here. */
export interface AisensyWebhookCall {
  event: string;
  result: AisensyWebhookResult;
  reason?: string;
  account?: string | null;
  payload?: unknown;
  /** When the caller already knows it (a parsed receipt); otherwise read off the payload. */
  message_id?: string;
}

const isDbReady = (): boolean => mongoose.connection.readyState === 1;

type Write = () => Promise<{ _id: Types.ObjectId }>;

/**
 * Run `write` after the current call has moved on; resolve with the saved row's
 * id when it is done, or null when it was not stored. Never rejects.
 */
function later(action: string, write: Write): Promise<string | null> {
  return new Promise((resolve) => {
    setImmediate(() => {
      store(action, write).then(resolve);
    });
  });
}

async function store(action: string, write: Write): Promise<string | null> {
  if (!isDbReady()) {
    logs.server.debug('aisensy', action, { msg: 'AiSensy log not stored: the database is not connected' });
    return null;
  }
  try {
    const row = await write();
    return String(row._id);
  } catch (error) {
    logs.server.error('aisensy', action, { error, msg: 'AiSensy log could not be stored' });
    return null;
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function apiLogDoc(call: AisensyApiCall) {
  return {
    at: new Date(),
    operation: call.operation,
    method: call.method,
    path: urlPath(call.url),
    status_code: call.status_code ?? null,
    duration_ms: Math.max(0, Math.round(call.duration_ms)),
    ok: call.ok,
    error: text(call.error),
    request_body: redactForLog(call.request),
    response_body: redactForLog(call.response),
    actor_id: text(call.actor_id),
    account: text(call.account),
    campaign_id: text(call.campaign_id),
    campaign_name: text(call.campaign_name),
    template_id: text(call.template_id),
    template_name: text(call.template_name),
    message_id: text(call.message_id),
  };
}

function webhookLogDoc(call: AisensyWebhookCall) {
  const ids = webhookIds(call.payload);
  return {
    at: new Date(),
    event: call.event,
    result: call.result,
    reason: text(call.reason),
    account: text(call.account),
    payload: redactForLog(call.payload),
    message_id: text(call.message_id) || ids.message_id,
    campaign_id: ids.campaign_id,
  };
}

/** Record one call to AiSensy. Fire and forget; resolves to the row's id, or null when it was not stored. */
export function recordApiCall(call: AisensyApiCall): Promise<string | null> {
  return later('apiLog', async () => AisensyApiLogModel.create(apiLogDoc(call)));
}

/**
 * Record one webhook post from AiSensy. Fire and forget — await it only where a
 * later step needs the row's id; resolves to that id, or null when it was not
 * stored (the reason is in the server log).
 */
export function recordWebhook(call: AisensyWebhookCall): Promise<string | null> {
  return later('webhookLog', async () => AisensyWebhookLogModel.create(webhookLogDoc(call)));
}

// ── Reading ──────────────────────────────────────────────────────────────────

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

interface LogFilterBase {
  /** ISO date-time; inclusive. */
  from?: string | null;
  /** ISO date-time; inclusive. */
  to?: string | null;
  /** An exact id: message, campaign or template. */
  search?: string | null;
}

export interface AisensyApiLogFilter extends LogFilterBase {
  operation?: string | null;
  ok?: boolean | null;
}

export interface AisensyWebhookLogFilter extends LogFilterBase {
  event?: string | null;
  result?: AisensyWebhookResult | null;
  /** What became of a post after it was accepted: PROCESSED, DUPLICATE, UNMATCHED, FAILED or RECEIVED. */
  processing_status?: WebhookProcessingStatus | null;
}

export interface PageArgs {
  page?: number | null;
  page_size?: number | null;
}

const trimmed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const dateOf = (value: unknown): Date | null => {
  const raw = trimmed(value);
  const date = new Date(raw);
  return raw && !Number.isNaN(date.getTime()) ? date : null;
};

/** The `at` window, or nothing when neither end is a real date. */
function atRange(filter: LogFilterBase): { at?: { $gte?: Date; $lte?: Date } } {
  const from = dateOf(filter.from);
  const to = dateOf(filter.to);
  if (!from && !to) return {};
  return { at: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } };
}

/** An exact match on any of the id fields, or nothing when the search is blank. */
function idSearch(search: unknown, fields: readonly string[]): { $or?: Record<string, string>[] } {
  const id = trimmed(search);
  return id ? { $or: fields.map((field) => ({ [field]: id })) } : {};
}

/** Page 1 onward, 1 to {@link MAX_PAGE_SIZE} rows; anything else falls back to the defaults. */
export function pageOf(args: PageArgs): { page: number; page_size: number } {
  const page = Number.isInteger(args.page) && Number(args.page) > 0 ? Number(args.page) : 1;
  const size = Number.isInteger(args.page_size) && Number(args.page_size) > 0 ? Number(args.page_size) : DEFAULT_PAGE_SIZE;
  return { page, page_size: Math.min(size, MAX_PAGE_SIZE) };
}

const API_ID_FIELDS = ['message_id', 'campaign_id', 'campaign_name', 'template_id', 'template_name'] as const;
const WEBHOOK_ID_FIELDS = ['message_id', 'campaign_id', 'wamid'] as const;

export function apiLogQuery(filter: AisensyApiLogFilter = {}): FilterQuery<AisensyApiLogDoc> {
  const operation = trimmed(filter.operation);
  return {
    ...atRange(filter),
    ...(operation ? { operation } : {}),
    ...(typeof filter.ok === 'boolean' ? { ok: filter.ok } : {}),
    ...idSearch(filter.search, API_ID_FIELDS),
  };
}

export function webhookLogQuery(filter: AisensyWebhookLogFilter = {}): FilterQuery<AisensyWebhookLogDoc> {
  const event = trimmed(filter.event);
  return {
    ...atRange(filter),
    ...(event ? { event } : {}),
    ...(filter.result ? { result: filter.result } : {}),
    ...(filter.processing_status ? { processing_status: filter.processing_status } : {}),
    ...idSearch(filter.search, WEBHOOK_ID_FIELDS),
  };
}

/** One page of a log, newest first, each row with its id and time as text. */
async function readPage<T extends { _id: Types.ObjectId; at: Date }>(model: Model<T>, query: FilterQuery<T>, args: PageArgs) {
  const { page, page_size } = pageOf(args);
  const [docs, total] = await Promise.all([
    model.find(query).sort({ at: -1, _id: -1 }).skip((page - 1) * page_size).limit(page_size).lean<T[]>(),
    model.countDocuments(query),
  ]);
  return { rows: docs.map((doc) => ({ ...doc, id: String(doc._id), at: new Date(doc.at).toISOString() })), total, page, page_size };
}

/** The API log, newest first, one page at a time. */
export function listAisensyApiLogs(filter: AisensyApiLogFilter | null | undefined, args: PageArgs) {
  return readPage<AisensyApiLogDoc>(AisensyApiLogModel, apiLogQuery(filter ?? {}), args);
}

/** One webhook post by its id, with its id and time as text; null when it is not (or no longer) kept. */
export async function aisensyWebhookLogById(id: string) {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await AisensyWebhookLogModel.findById(id).lean<AisensyWebhookLogDoc>();
  return doc ? { ...doc, id: String(doc._id), at: new Date(doc.at).toISOString() } : null;
}

/** The webhook log, newest first, one page at a time. */
export function listAisensyWebhookLogs(filter: AisensyWebhookLogFilter | null | undefined, args: PageArgs) {
  return readPage<AisensyWebhookLogDoc>(AisensyWebhookLogModel, webhookLogQuery(filter ?? {}), args);
}
