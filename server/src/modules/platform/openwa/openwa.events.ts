import { createHmac, timingSafeEqual } from 'node:crypto';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { OpenWaEventModel, type OpenWaEventDoc } from './openwa.model';
import { redact } from './openwa.redact';

/**
 * Events the gateway delivers to Duncit's webhook (openwa.webhook.router.ts): messages in and out,
 * acks and receipts, edits, deletions, reactions, group changes, joins and leaves, join requests,
 * session status and QR, calls. Each is checked against the signature, stored once however often it
 * is delivered (the gateway's idempotency key), and kept for the retention set in Tech › OpenWA.
 */

export const EVENT_DATA_MAX = 16_000;
const DUPLICATE_KEY = 11000;

/** True when `header` is the gateway's `sha256=<hex>` HMAC of exactly these bytes with this secret. */
export function validSignature(body: Buffer, header: string, secret: string): boolean {
  if (!secret || !header.startsWith('sha256=')) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(body).digest('hex'), 'utf8');
  const given = Buffer.from(header.slice('sha256='.length), 'utf8');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface WebhookPayload {
  event: string;
  timestamp?: string;
  sessionId: string;
  idempotencyKey?: string;
  deliveryId?: string;
  data?: Record<string, unknown>;
}

/** A delivery body, or null when it is not one. */
export function parsePayload(text: string): WebhookPayload | null {
  try {
    const value = JSON.parse(text) as Partial<WebhookPayload>;
    if (typeof value?.event !== 'string' || typeof value.sessionId !== 'string') return null;
    return value as WebhookPayload;
  } catch {
    return null;
  }
}

const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value.slice(0, 200) : null);

/** The chat an event is about, by the fields the gateway's event families use. */
export function chatOf(data: Record<string, unknown>): string | null {
  const chat = data.chat && typeof data.chat === 'object' ? (data.chat as Record<string, unknown>).id : null;
  const party = data.fromMe === true ? data.to : data.from;
  return str(data.chatId) ?? str(chat) ?? str(data.groupId) ?? str(party);
}

export function messageOf(event: string, data: Record<string, unknown>): string | null {
  if (!event.startsWith('message.') && event !== 'poll.vote') return null;
  return str(data.messageId) ?? str(data.id);
}

/** The data as it may be kept: credentials and inline media out, at most EVENT_DATA_MAX characters. */
export function storedData(data: Record<string, unknown> | undefined): string {
  const value = data ?? {};
  const json = JSON.stringify(redact(value).value);
  if (json.length <= EVENT_DATA_MAX) return json;
  const scalars = Object.fromEntries(Object.entries(value).filter(([, v]) => v === null || ['string', 'number', 'boolean'].includes(typeof v)));
  return JSON.stringify({ ...(redact(scalars).value as object), truncated: true }).slice(0, EVENT_DATA_MAX);
}

let accounts: { at: number; bySession: Map<string, string> } | null = null;
const ACCOUNT_TTL_MS = 60_000;

/** The account a gateway session belongs to (cached a minute). Also read by the WhatsApp bots. */
export async function accountForSession(sessionId: string, now = Date.now()): Promise<string | null> {
  if (!accounts || now - accounts.at > ACCOUNT_TTL_MS) {
    const rows = await WaConnectionModel.find().select('key session_id').lean();
    accounts = { at: now, bySession: new Map(rows.map((row) => [row.session_id ?? '', row.key])) };
  }
  return accounts.bySession.get(sessionId) ?? null;
}

/** Forget the session → account map (tests; after an account is linked). */
export function forgetEventAccounts(): void {
  accounts = null;
}

function occurredAt(raw: string | undefined): Date {
  const ms = raw ? Date.parse(raw) : Number.NaN;
  return Number.isNaN(ms) ? new Date() : new Date(ms);
}

/** Store one delivery; a repeat of the same event only counts the delivery. Answers whether it was new. */
export async function storeEvent(payload: WebhookPayload, headerKey: string | null, headerDelivery: string | null): Promise<boolean> {
  const data = payload.data ?? {};
  const key = headerKey ?? payload.idempotencyKey ?? `${payload.sessionId}:${payload.event}:${payload.deliveryId ?? payload.timestamp ?? Date.now()}`;
  try {
    await OpenWaEventModel.create({
      idempotency_key: key.slice(0, 300),
      delivery_id: (headerDelivery ?? payload.deliveryId ?? '').slice(0, 200),
      event: payload.event.slice(0, 64),
      session_id: payload.sessionId.slice(0, 128),
      account_id: await accountForSession(payload.sessionId),
      chat_id: chatOf(data),
      message_id: messageOf(payload.event, data),
      occurred_at: occurredAt(payload.timestamp),
      data_json: storedData(data),
    });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code !== DUPLICATE_KEY) throw error;
    await OpenWaEventModel.updateOne({ idempotency_key: key.slice(0, 300) }, { $inc: { deliveries: 1 } });
    return false;
  }
}

export interface EventFilter {
  event?: string | null;
  account_id?: string | null;
  chat_id?: string | null;
  message_id?: string | null;
  since?: string | null;
  until?: string | null;
}

const PAGE_MAX = 100;

/** The events the gateway can deliver (WEBHOOK_EVENTS in the gateway's webhook.dto.ts). */
export const OPENWA_EVENTS = [
  'message.received',
  'message.sent',
  'message.ack',
  'message.receipt',
  'message.failed',
  'message.revoked',
  'message.reaction',
  'message.edited',
  'status.received',
  'session.status',
  'session.qr',
  'session.authenticated',
  'session.disconnected',
  'session.reconnect_loop',
  'session.restriction',
  'presence.update',
  'event.response',
  'poll.vote',
  'group.join',
  'group.leave',
  'group.update',
  'group.join_request',
  'call.received',
  'call.accepted',
  'call.rejected',
  'call.missed',
] as const;

/** One event by name, or a family (`message.*`) as the names in it; null for anything else. */
export function eventNames(raw: string): string[] | null {
  if (raw.endsWith('.*')) {
    const family = `${raw.slice(0, -2)}.`;
    const names = OPENWA_EVENTS.filter((name) => name.startsWith(family));
    return names.length > 0 ? names : null;
  }
  return (OPENWA_EVENTS as readonly string[]).includes(raw) ? [raw] : null;
}

function eventQuery(filter: EventFilter): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  if (filter.event) query.event = { $in: eventNames(filter.event) ?? [] };
  for (const key of ['account_id', 'chat_id', 'message_id'] as const) if (filter[key]) query[key] = filter[key];
  const at: Record<string, Date> = {};
  if (filter.since) at.$gte = new Date(filter.since);
  if (filter.until) at.$lt = new Date(filter.until);
  if (Object.keys(at).length > 0) query.received_at = at;
  return query;
}

export const toEventRow = (row: OpenWaEventDoc) => ({
  id: String(row._id),
  event: row.event,
  account_id: row.account_id ?? null,
  chat_id: row.chat_id ?? null,
  message_id: row.message_id ?? null,
  occurred_at: new Date(row.occurred_at).toISOString(),
  received_at: new Date(row.received_at).toISOString(),
  deliveries: row.deliveries ?? 1,
  idempotency_key: row.idempotency_key,
  data_json: row.data_json ?? '{}',
});

export async function listEvents(filter: EventFilter, page?: number | null, pageSize?: number | null) {
  const size = Math.min(PAGE_MAX, Math.max(1, Math.trunc(pageSize ?? 50)));
  const at = Math.max(1, Math.trunc(page ?? 1));
  const query = eventQuery(filter);
  const [rows, total, newest] = await Promise.all([
    OpenWaEventModel.find(query).sort({ received_at: -1, _id: -1 }).skip((at - 1) * size).limit(size).lean<OpenWaEventDoc[]>(),
    OpenWaEventModel.countDocuments(query),
    OpenWaEventModel.findOne().sort({ received_at: -1 }).select('received_at').lean<OpenWaEventDoc>(),
  ]);
  return {
    items: rows.map(toEventRow),
    total,
    page: at,
    page_size: size,
    last_received_at: newest ? new Date(newest.received_at).toISOString() : null,
  };
}

/** Drop events past the retention; answers how many went. */
export async function pruneEvents(retentionDays: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
  const { deletedCount } = await OpenWaEventModel.deleteMany({ received_at: { $lt: cutoff } });
  return deletedCount ?? 0;
}
