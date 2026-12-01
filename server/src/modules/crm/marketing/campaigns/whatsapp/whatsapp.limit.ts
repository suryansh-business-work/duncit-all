import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { socialJson, withQuery } from '../../social/providers/http';
import { graphUrl } from '../../social/providers/meta';
import { WaMessagingLimitModel, type WaMessagingLimit } from './waMessagingLimit.model';

/**
 * Where the messaging limit is read from: Meta itself, live; else what its
 * webhook last reported; else the tier AiSensy names. Nothing is worked out
 * here: the answer is in their own words, for messagingLimit.ts to read.
 */

export type LimitSource = 'META' | 'META_WEBHOOK' | 'AISENSY' | '';

export interface ReportedLimit {
  raw: string;
  source: LimitSource;
}

type Row = Record<string, unknown>;

const rowOf = (value: unknown): Row => (typeof value === 'object' && value !== null ? (value as Row) : {});
const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.map(rowOf) : []);
const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** Used when the Tech portal names no version. */
const GRAPH_VERSION = 'v25.0';
const TIMEOUT_MS = 15_000;

/** Meta's answer for the number; '' when the Tech portal holds no number or token, or Meta refused. */
async function metaLimit(): Promise<string> {
  const values = await Promise.all([
    getRuntimeEnvValue('WHATSAPP_PHONE_NUMBER_ID'),
    getRuntimeEnvValue('WHATSAPP_ACCESS_TOKEN'),
    getRuntimeEnvValue('WHATSAPP_GRAPH_VERSION'),
  ]);
  const [phoneId, token, version] = values.map((value) => value.trim());
  if (!phoneId || !token) return '';
  const read = async (field: string): Promise<string> => {
    const url = withQuery(graphUrl(version || GRAPH_VERSION, `/${encodeURIComponent(phoneId)}`), { fields: field });
    const answer = await socialJson<Row>('WhatsApp', url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return text(answer[field]);
  };
  try {
    // The second is the field it replaced: asked by itself, as Meta refuses a whole request for a field it dropped.
    return (await read('whatsapp_business_manager_messaging_limit')) || (await read('messaging_limit_tier'));
  } catch (error) {
    logs.server.warn('campaigns', 'messagingLimit', { error });
    return '';
  }
}

/** What Meta's webhook last reported. */
async function webhookLimit(): Promise<string> {
  const latest = await WaMessagingLimitModel.findOne().sort({ reported_at: -1 }).select('limit').lean<Pick<WaMessagingLimit, 'limit'>>();
  return latest?.limit ?? '';
}

/** The limit as it was last told, and by whom. */
export async function reportedLimit(aisensyTier: string): Promise<ReportedLimit> {
  const meta = await metaLimit();
  if (meta) return { raw: meta, source: 'META' };
  const webhook = await webhookLimit();
  if (webhook) return { raw: webhook, source: 'META_WEBHOOK' };
  return { raw: aisensyTier, source: aisensyTier ? 'AISENSY' : '' };
}

/** The fields a limit comes in, the current one first; the rest are what Meta sent before it. */
const LIMIT_FIELDS = ['max_daily_conversations_per_business', 'max_daily_conversations_per_phone', 'max_daily_conversation_per_phone', 'current_limit'] as const;

const SUBSCRIPTIONS: ReadonlySet<string> = new Set(['business_capability_update', 'phone_number_quality_update']);

/** The limit one change reports; `current_limit` of a throughput upgrade is about speed, not about people. */
function limitOf(change: Row): Pick<WaMessagingLimit, 'limit' | 'field'> | null {
  if (!SUBSCRIPTIONS.has(text(change.field))) return null;
  const value = rowOf(change.value);
  const field = LIMIT_FIELDS.find((name) => text(value[name]) && (name !== 'current_limit' || value.event !== 'THROUGHPUT_UPGRADE'));
  return field ? { limit: text(value[field]), field } : null;
}

/** Every limit a webhook delivery reports, as Meta wrote it. Nothing from any other delivery. */
export function parseLimitWebhook(payload: unknown): WaMessagingLimit[] {
  const body = rowOf(payload);
  if (body.object !== 'whatsapp_business_account') return [];
  return rowsOf(body.entry).flatMap((entry) => {
    const waba_id = text(entry.id);
    const seconds = Number(entry.time);
    if (!waba_id || !(seconds > 0)) return [];
    const limits = rowsOf(entry.changes).flatMap((change) => limitOf(change) ?? []);
    return limits.map((limit) => ({ waba_id, ...limit, reported_at: new Date(seconds * 1_000) }));
  });
}

/** Keep what a delivery reports. A repeat changes nothing, and one that comes late does not undo a newer one. */
export async function storeLimitWebhook(payload: unknown): Promise<void> {
  await inSequence(parseLimitWebhook(payload), async ({ waba_id, ...report }) => {
    await WaMessagingLimitModel.updateOne({ waba_id }, { $setOnInsert: report }, { upsert: true });
    await WaMessagingLimitModel.updateOne({ waba_id, reported_at: { $lt: report.reported_at } }, { $set: report });
  });
}
