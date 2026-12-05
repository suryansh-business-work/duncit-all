import { stateFromProviderWord, type DeliveryState } from './delivery.lifecycle';

/**
 * A status receipt out of whatever AiSensy posted.
 *
 * AiSensy does not publish the shape of its status webhook, so this reads the
 * field names both AiSensy's own payloads and Meta's Cloud API use, at any
 * depth up to {@link MAX_DEPTH} — and keeps the raw post beside it (the
 * webhook log) so a field it misses is visible rather than lost. It never
 * invents a value: a field it cannot find is left empty, and a post without a
 * status word AND a message id is not a receipt at all.
 */

export interface DeliveryReceipt {
  /** AiSensy's `submitted_message_id`, the id our send recorded. */
  message_id: string;
  /** Meta's own id (`wamid.…`) when the post carries one. */
  wamid: string;
  state: DeliveryState;
  /** The provider's own word, exactly as it wrote it. */
  provider_status: string;
  /** When the provider says it happened; null when it says nothing. */
  at: Date | null;
  failure_code: string;
  failure_reason: string;
  /** The provider's id for the post itself, when it gives one — what a re-post repeats. */
  event_id: string;
}

type Row = Record<string, unknown>;

const MAX_DEPTH = 4;
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);

function textOf(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

/** The first non-empty text among `keys` on `row`. */
function first(row: Row, keys: readonly string[]): string {
  for (const key of keys) {
    const found = textOf(row[key]);
    if (found) return found;
  }
  return '';
}

const STATUS_KEYS = ['status', 'message_status', 'messageStatus', 'deliveryStatus', 'delivery_status'] as const;
const MESSAGE_ID_KEYS = ['submitted_message_id', 'submittedMessageId', 'messageId', 'message_id', 'msgId'] as const;
const WAMID_KEYS = ['wamid', 'whatsappMessageId', 'whatsapp_message_id', 'waMessageId', 'wa_message_id', 'metaMessageId'] as const;
const EVENT_ID_KEYS = ['event_id', 'eventId', 'webhook_id', 'webhookId'] as const;
const REASON_KEYS = ['failure_reason', 'failureReason', 'failedReason', 'failed_reason', 'reason', 'errorMessage', 'error_message'] as const;
const CODE_KEYS = ['failure_code', 'failureCode', 'errorCode', 'error_code', 'code'] as const;

/** Unix seconds, unix milliseconds or an ISO date — whichever the provider wrote. */
export function momentOf(raw: string): Date | null {
  if (!raw) return null;
  const number = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  let date: Date;
  if (Number.isFinite(number)) date = new Date(raw.length <= 10 ? number * 1000 : number);
  else date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** When the receipt says its status happened: a field named for the status first, then a plain timestamp. */
function atOf(row: Row, word: string): Date | null {
  const lower = word.toLowerCase();
  return momentOf(first(row, [`${lower}_at`, `${lower}At`, 'timestamp', 'time', 'updated_at', 'updatedAt']));
}

/** A failure out of one object: AiSensy's `failureResponse`, Meta's `errors[]`, or flat fields. */
function failureOf(row: Row): { code: string; reason: string } {
  const nested = [row.failureResponse, row.failure, row.error, ...(Array.isArray(row.errors) ? row.errors : [])].filter(isRow);
  for (const part of nested) {
    const details = isRow(part.error_data) ? textOf(part.error_data.details) : '';
    const reason = details || first(part, ['message', 'title', ...REASON_KEYS]);
    const code = first(part, ['code', ...CODE_KEYS]);
    if (reason || code) return { code, reason };
  }
  const reason = first(row, REASON_KEYS) || (typeof row.error === 'string' ? row.error.trim() : '');
  return { code: first(row, CODE_KEYS), reason };
}

/** A wamid wherever it sits: a named field, or an `id` that is visibly Meta's. */
function wamidOf(row: Row): string {
  const named = first(row, WAMID_KEYS);
  if (named) return named;
  const id = textOf(row.id);
  return id.startsWith('wamid.') ? id : '';
}

/** A receipt out of one object, or null when it is not one. */
function receiptHere(row: Row, eventId: string): DeliveryReceipt | null {
  const provider_status = first(row, STATUS_KEYS);
  const state = stateFromProviderWord(provider_status);
  const wamid = wamidOf(row);
  const message_id = first(row, MESSAGE_ID_KEYS) || wamid;
  if (!state || !message_id) return null;
  const failure = state === 'FAILED' || state === 'REJECTED' || state === 'EXPIRED' ? failureOf(row) : { code: '', reason: '' };
  return {
    message_id,
    wamid,
    state,
    provider_status,
    at: atOf(row, provider_status),
    failure_code: failure.code,
    failure_reason: failure.reason,
    event_id: eventId,
  };
}

function search(value: unknown, depth: number, eventId: string): DeliveryReceipt | null {
  if (Array.isArray(value)) {
    for (const entry of value) {
      // A list is not a level of its own: Meta nests entry[].changes[].value.statuses[].
      const found = search(entry, depth, eventId);
      if (found) return found;
    }
    return null;
  }
  if (!isRow(value)) return null;
  const here = receiptHere(value, eventId);
  if (here || depth === 0) return here;
  for (const entry of Object.values(value)) {
    const found = search(entry, depth - 1, eventId);
    if (found) return found;
  }
  return null;
}

/** The receipt anywhere in a post, or null when the post is something else. */
export function parseDeliveryReceipt(body: unknown): DeliveryReceipt | null {
  const eventId = isRow(body) ? first(body, EVENT_ID_KEYS) : '';
  return search(body, MAX_DEPTH, eventId);
}
