import { randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { apiKeyService } from '@modules/platform/apiKey/apiKey.service';
import { ApiKeyModel } from '@modules/platform/apiKey/apiKey.model';
import { sealToken } from '@modules/crm/marketing/social/social.tokens';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  BUILT_IN_INTEGRATIONS,
  DEFAULT_RATE_LIMIT,
  MAX_RATE_LIMIT,
  MIN_RATE_LIMIT,
  ONBOARDING_SCOPES,
  isOnboardingEvent,
  type OnboardingEvent,
} from './onboardingIntegration.constants';
import {
  OnboardingCallbackHookModel,
  OnboardingDeliveryModel,
  OnboardingIntegrationLogModel,
  OnboardingIntegrationModel,
  type IOnboardingCallbackHook,
  type IOnboardingDelivery,
  type IOnboardingIntegration,
  type IOnboardingIntegrationLog,
} from './onboardingIntegration.model';
import { assertCallbackUrl, retryDelivery, runDelivery } from './onboardingDelivery';
import { maskText, newCorrelationId } from './onboardingLog';

/**
 * Onboarding › Settings › APIs & Integrations, server side: the integrations
 * and their credentials, the callback hooks, the delivery history and the
 * Integration Logs. Every write is checked here, whoever calls it — the
 * portal, the Developers portal or MCP — and nothing ever hands back a stored
 * secret: an API key is shown once at creation, a hook secret never.
 */

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const notFound = (what: string) => new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });
const iso = (value: Date | null | undefined) => (value ? new Date(value).toISOString() : null);
const oid = (value: string | null | undefined) => (value && Types.ObjectId.isValid(value) ? new Types.ObjectId(value) : null);

const BUILT_IN_NAMES: Record<string, string> = { WEBSITE: 'Website', OPENWA: 'OpenWA (WhatsApp)', EMAIL: 'Email', MCP: 'Duncit MCP' };
const NAME_LIMIT = 80;

/** Built-in rows appear on first read; their switch is what the engine checks. */
async function ensureBuiltIns(): Promise<void> {
  await Promise.all(
    BUILT_IN_INTEGRATIONS.map((key) =>
      OnboardingIntegrationModel.updateOne(
        { key },
        { $setOnInsert: { key, kind: key, name: BUILT_IN_NAMES[key], enabled: true, scopes: [], rate_limit_per_minute: DEFAULT_RATE_LIMIT } },
        { upsert: true }
      )
    )
  );
}

function checkScopes(scopes: readonly string[] | null | undefined): string[] {
  const picked = [...new Set((scopes ?? []).map((scope) => scope.trim()))];
  const unknown = picked.filter((scope) => !(ONBOARDING_SCOPES as readonly string[]).includes(scope));
  if (unknown.length) throw bad(`Unknown scope: ${unknown.join(', ')}`);
  if (picked.length === 0) throw bad('Give the credential at least one scope');
  return picked;
}

function checkRate(value: number | null | undefined): number {
  const rate = value ?? DEFAULT_RATE_LIMIT;
  if (!Number.isInteger(rate) || rate < MIN_RATE_LIMIT || rate > MAX_RATE_LIMIT) {
    throw bad(`The rate limit is a whole number of requests per minute from ${MIN_RATE_LIMIT} to ${MAX_RATE_LIMIT}`);
  }
  return rate;
}

function checkName(value: string | null | undefined): string {
  const name = (value ?? '').trim();
  if (!name) throw bad('Name the integration');
  if (name.length > NAME_LIMIT) throw bad(`Keep the name under ${NAME_LIMIT} characters`);
  return name;
}

async function pubIntegration(row: IOnboardingIntegration) {
  const key = row.api_key_id ? await ApiKeyModel.findById(row.api_key_id).select('key_prefix revoked_at last_used_at').lean() : null;
  return {
    key: row.key,
    kind: row.kind,
    name: row.name,
    enabled: row.enabled,
    scopes: row.scopes,
    rate_limit_per_minute: row.rate_limit_per_minute,
    key_prefix: key && !key.revoked_at ? key.key_prefix : null,
    key_last_used_at: iso(key?.last_used_at),
    last_success_at: iso(row.last_success_at),
    last_failure_at: iso(row.last_failure_at),
    last_error: maskText(row.last_error ?? ''),
    updated_at: iso(row.updated_at),
  };
}

const pubHook = (row: IOnboardingCallbackHook) => ({
  id: String(row._id),
  name: row.name,
  url: row.url,
  events: row.events,
  secret_hint: row.secret_hint,
  enabled: row.enabled,
  last_success_at: iso(row.last_success_at),
  last_failure_at: iso(row.last_failure_at),
  updated_at: iso(row.updated_at),
});

/** A delivery as people may see it: the OpenWA phone masked, the history kept. */
const pubDelivery = (row: IOnboardingDelivery) => {
  const payload = { ...(row.payload ?? {}) } as Record<string, unknown>;
  if (typeof payload.phone === 'string') payload.phone = maskText(payload.phone);
  return {
    id: String(row._id),
    channel: row.channel,
    event: row.event,
    idempotency_key: row.idempotency_key,
    correlation_id: row.correlation_id,
    hook_id: row.hook_id ? String(row.hook_id) : null,
    meeting_id: row.meeting_id ? String(row.meeting_id) : null,
    status: row.status,
    attempts: row.attempts,
    next_attempt_at: iso(row.next_attempt_at),
    last_error: maskText(row.last_error ?? ''),
    payload: JSON.stringify(payload),
    history: (row.history ?? []).map((item) => ({
      at: new Date(item.at).toISOString(),
      ok: item.ok,
      status_code: item.status_code ?? null,
      duration_ms: item.duration_ms ?? 0,
      error: maskText(item.error ?? ''),
    })),
    test: row.test,
    created_at: iso(row.created_at),
  };
};

/** runTableQuery hands back hydrated documents: read plain values, never spread them. */
const plain = <T>(doc: T): T => {
  const maybe = doc as T & { toObject?: () => T };
  return typeof maybe.toObject === 'function' ? maybe.toObject() : doc;
};

const pubLog = (row: IOnboardingIntegrationLog) => ({
  id: String(row._id),
  kind: row.kind,
  status: row.status,
  source: row.source ?? null,
  integration: row.integration,
  event_type: row.event_type,
  correlation_id: row.correlation_id,
  applicant_id: row.applicant_id,
  meeting_id: row.meeting_id,
  request_no: row.request_no,
  crm_lead_id: row.crm_lead_id,
  duration_ms: row.duration_ms,
  retry_count: row.retry_count,
  error: row.error,
  summary: row.summary,
  request: row.request,
  response: row.response,
  delivery_id: row.delivery_id ? String(row.delivery_id) : null,
  created_at: iso(row.created_at),
});

const DELIVERY_TABLE: TableEntityConfig = {
  searchFields: ['event', 'idempotency_key', 'correlation_id', 'last_error'],
  sortFields: { created_at: 'created_at', event: 'event', status: 'status', attempts: 'attempts', channel: 'channel' },
  filterFields: { channel: { type: 'string' }, event: { type: 'string' }, status: { type: 'string' }, created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

const LOG_TABLE: TableEntityConfig = {
  searchFields: ['event_type', 'correlation_id', 'request_no', 'meeting_id', 'applicant_id', 'summary', 'error', 'integration'],
  sortFields: { created_at: 'created_at', kind: 'kind', status: 'status', duration_ms: 'duration_ms', retry_count: 'retry_count', event_type: 'event_type' },
  filterFields: {
    kind: { type: 'string' },
    status: { type: 'string' },
    source: { type: 'string' },
    integration: { type: 'string' },
    event_type: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export interface HookInput {
  id?: string | null;
  name: string;
  url: string;
  events: string[];
  enabled?: boolean | null;
}

export const onboardingIntegrationService = {
  async integrations() {
    await ensureBuiltIns();
    const rows = await OnboardingIntegrationModel.find().sort({ kind: 1, name: 1 }).lean();
    return Promise.all(rows.map(pubIntegration));
  },

  /** A partner credential: an API key with only onboarding scopes. The raw key is returned this once. */
  async createApiClient(input: { name: string; scopes: string[]; rate_limit_per_minute?: number | null }, by: string) {
    const name = checkName(input.name);
    const scopes = checkScopes(input.scopes);
    const rate = checkRate(input.rate_limit_per_minute);
    const { raw_key, pub } = await apiKeyService.create(by, `Onboarding · ${name}`.slice(0, NAME_LIMIT), scopes);
    const key = `API_${randomBytes(4).toString('hex').toUpperCase()}`;
    const row = await OnboardingIntegrationModel.create({ key, kind: 'API_CLIENT', name, scopes, rate_limit_per_minute: rate, api_key_id: new Types.ObjectId(pub.id), updated_by: oid(by) });
    return { integration: await pubIntegration(row.toObject()), raw_key };
  },

  async updateIntegration(key: string, input: { name?: string | null; enabled?: boolean | null; scopes?: string[] | null; rate_limit_per_minute?: number | null }, by: string) {
    const row = await OnboardingIntegrationModel.findOne({ key });
    if (!row) throw notFound('Integration');
    if (input.name != null) row.name = checkName(input.name);
    if (input.enabled != null) row.enabled = input.enabled;
    if (input.rate_limit_per_minute != null) row.rate_limit_per_minute = checkRate(input.rate_limit_per_minute);
    if (input.scopes != null) {
      if (row.kind !== 'API_CLIENT') throw bad('Only an API client has scopes');
      row.scopes = checkScopes(input.scopes);
      if (row.api_key_id) await ApiKeyModel.updateOne({ _id: row.api_key_id }, { $set: { scopes: row.scopes } });
    }
    row.updated_by = oid(by);
    await row.save();
    return pubIntegration(row.toObject());
  },

  /** Revokes the client's current key and issues a new one — shown once. */
  async rotateKey(key: string, by: string) {
    const row = await OnboardingIntegrationModel.findOne({ key, kind: 'API_CLIENT' });
    if (!row) throw notFound('API client');
    if (row.api_key_id) await ApiKeyModel.updateOne({ _id: row.api_key_id, revoked_at: null }, { $set: { revoked_at: new Date() } });
    const { raw_key, pub } = await apiKeyService.create(by, `Onboarding · ${row.name}`.slice(0, NAME_LIMIT), row.scopes);
    row.api_key_id = new Types.ObjectId(pub.id);
    row.updated_by = oid(by);
    await row.save();
    return { integration: await pubIntegration(row.toObject()), raw_key };
  },

  /** Revokes the key and switches the client off; the row stays for its logs. */
  async revokeApiClient(key: string, by: string) {
    const row = await OnboardingIntegrationModel.findOne({ key, kind: 'API_CLIENT' });
    if (!row) throw notFound('API client');
    if (row.api_key_id) await ApiKeyModel.updateOne({ _id: row.api_key_id, revoked_at: null }, { $set: { revoked_at: new Date() } });
    row.enabled = false;
    row.updated_by = oid(by);
    await row.save();
    return pubIntegration(row.toObject());
  },

  async hooks() {
    const rows = await OnboardingCallbackHookModel.find().sort({ created_at: -1 }).lean();
    return rows.map(pubHook);
  },

  /** Creates or edits a hook. A new hook's signing secret is returned this once; an edit never shows it. */
  async saveHook(input: HookInput, by: string) {
    const name = checkName(input.name);
    const url = (await assertCallbackUrl((input.url ?? '').trim()).catch((error: Error) => Promise.reject(bad(error.message)))).toString();
    const events = [...new Set(input.events ?? [])];
    if (events.length === 0) throw bad('Pick at least one event');
    const unknown = events.filter((event) => !isOnboardingEvent(event));
    if (unknown.length) throw bad(`Unknown event: ${unknown.join(', ')}`);
    const fields = { name, url, events: events as OnboardingEvent[], enabled: input.enabled ?? true, updated_by: oid(by) };
    if (input.id) {
      const row = await OnboardingCallbackHookModel.findByIdAndUpdate(oid(input.id), { $set: fields }, { new: true }).lean();
      if (!row) throw notFound('Callback hook');
      return { hook: pubHook(row), secret: null };
    }
    const secret = `whsec_${randomBytes(24).toString('hex')}`;
    const row = await OnboardingCallbackHookModel.create({ ...fields, secret_sealed: sealToken(secret), secret_hint: secret.slice(-4) });
    return { hook: pubHook(row.toObject()), secret };
  },

  async deleteHook(id: string) {
    const result = await OnboardingCallbackHookModel.deleteOne({ _id: oid(id) });
    if (result.deletedCount === 0) throw notFound('Callback hook');
    return true;
  },

  /** Sends one signed sample event to the hook now, and reports what came back. */
  async testHook(id: string, event?: string | null) {
    const hook = await OnboardingCallbackHookModel.findById(oid(id)).lean();
    if (!hook) throw notFound('Callback hook');
    const chosen = event && isOnboardingEvent(event) ? event : (hook.events[0] ?? 'onboarding.meeting.booked');
    const correlation = newCorrelationId();
    const key = `test:${String(hook._id)}:${correlation}`;
    const row = await OnboardingDeliveryModel.create({
      channel: 'WEBHOOK',
      event: chosen,
      idempotency_key: key,
      correlation_id: correlation,
      hook_id: hook._id,
      test: true,
      payload: { id: key, event: chosen, test: true, occurred_at: new Date().toISOString(), data: { request_no: 'DUN-TEST-000000', kind: 'HOST', status: 'REQUESTED' } },
    });
    const done = await runDelivery(row.toObject());
    return pubDelivery(done ?? row.toObject());
  },

  async deliveriesTable(query?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IOnboardingDelivery>(OnboardingDeliveryModel, {}, query, DELIVERY_TABLE);
    return { rows: docs.map((doc) => pubDelivery(plain(doc))), total, page, page_size };
  },

  async retryDelivery(id: string) {
    try {
      return pubDelivery(await retryDelivery(id));
    } catch (error) {
      throw bad(error instanceof Error ? error.message : String(error));
    }
  },

  async logsTable(query?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IOnboardingIntegrationLog>(OnboardingIntegrationLogModel, {}, query, LOG_TABLE);
    return { rows: docs.map((doc) => pubLog(plain(doc))), total, page, page_size };
  },

  async log(id: string) {
    const row = await OnboardingIntegrationLogModel.findById(oid(id)).lean();
    return row ? pubLog(row) : null;
  },
};
