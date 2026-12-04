import type { GatewayAnswer } from '@modules/crm/whatsapp/whatsapp.client';
import { codeForStatus, failure, reasonForStatus, type EvidencePage, type OpenWaEvidence, type Verification } from './openwa.envelope';
import { LIST_MAX, redact } from './openwa.redact';

/**
 * A gateway answer as evidence: what it holds (credentials and files taken out), how complete it is,
 * and the ids it can be checked by.
 */

/** Where a gateway list keeps its rows when it wraps them. */
const LIST_KEYS = ['messages', 'items', 'data', 'results', 'hits', 'rows', 'chats', 'contacts', 'groups'] as const;
/** Ids in an answer worth quoting: a sent message, a batch, a created record. */
const ID_KEYS = ['messageId', 'id', 'batchId', 'waMessageId', 'inviteCode', 'deliveryId'] as const;

type Paging = { limit?: unknown; offset?: unknown };

function rowsOf(data: unknown): { rows: unknown[]; total: number | null } | null {
  if (Array.isArray(data)) return { rows: data, total: null };
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const key = LIST_KEYS.find((k) => Array.isArray(record[k]));
  if (!key) return null;
  return { rows: record[key] as unknown[], total: typeof record.total === 'number' ? record.total : null };
}

const asNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** How much of the list the answer holds; null for an answer that is not a list. */
export function pageOf(data: unknown, query: Paging): EvidencePage | null {
  const list = rowsOf(data);
  if (!list) return null;
  const limit = asNumber(query.limit);
  const offset = asNumber(query.offset);
  const returned = list.rows.length;
  let hasMore: boolean | null = null;
  if (list.total !== null) hasMore = (offset ?? 0) + returned < list.total;
  else if (limit !== null) hasMore = returned >= limit;
  return { limit, offset, returned, has_more: hasMore, complete: hasMore === false || (hasMore === null && returned < LIST_MAX) };
}

function isEmpty(data: unknown): boolean {
  if (data === null || data === undefined || data === '') return true;
  const list = rowsOf(data);
  if (list) return list.rows.length === 0;
  return typeof data === 'object' && Object.keys(data).length === 0;
}

export function evidenceIdsOf(data: unknown): string[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  const record = data as Record<string, unknown>;
  return ID_KEYS.map((key) => record[key]).filter((value): value is string => typeof value === 'string' && value.length > 0 && value.length < 200);
}

type Base = Pick<OpenWaEvidence, 'scope' | 'capability'>;

/** The evidence for one gateway answer. */
export function evidenceFromAnswer(answer: GatewayAnswer, query: Paging, base: Base): OpenWaEvidence {
  if (answer.status >= 300) {
    return failure(codeForStatus(answer.status), reasonForStatus(answer.status, answer.error), {
      ...base,
      live: true,
      http_status: answer.status,
    });
  }
  const reasons: string[] = [];
  let data = answer.data;
  if (answer.byteLength > 0) {
    data = { mime_type: answer.contentType || 'application/octet-stream', size_bytes: answer.byteLength };
    reasons.push('The gateway holds this file; its bytes are not passed through. Open it in the CRM or the Tech portal.');
  }
  const { value, notes } = redact(data);
  reasons.push(...notes);
  const page = pageOf(answer.data, query);
  const trimmed = notes.some((note) => note.startsWith('A list of'));
  let verification: Verification = 'VERIFIED';
  if (isEmpty(answer.data) && answer.byteLength === 0) {
    verification = 'NO_DATA';
    reasons.push('The gateway answered and holds nothing for this request.');
  } else if (trimmed || page?.has_more) {
    verification = 'PARTIALLY_VERIFIED';
    if (page?.has_more) reasons.push('More rows exist; ask for the next page (offset).');
  }
  return {
    status: 'OK',
    verification,
    source: 'OPENWA_LIVE',
    live: true,
    synced_at: new Date().toISOString(),
    timezone: 'UTC',
    ...base,
    evidence_ids: evidenceIdsOf(answer.data),
    page,
    error: null,
    reasons,
    data: value,
  };
}
