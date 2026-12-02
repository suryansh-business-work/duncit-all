/**
 * One WhatsApp message in the shape every OpenWA history answer uses, whether it was read live from
 * WhatsApp Web, from the gateway's store or from the CRM's own copy. Times are ISO 8601 UTC.
 */

export interface HistoryMessage {
  id: string;
  chat_id: string;
  direction: 'IN' | 'OUT';
  sender_id: string | null;
  sender_name: string | null;
  sender_phone: string | null;
  type: string;
  text: string;
  timestamp: string | null;
  quoted_id: string | null;
  quoted_text: string | null;
  mentions: string[];
  forwarded: boolean;
  has_media: boolean;
  media_mime_type: string | null;
  media_file_name: string | null;
  media_size_bytes: number | null;
  /** sent / delivered / read / played, when the gateway or an ack event says. */
  delivery_status: string | null;
  reactions: { emoji: string; sender_id: string }[];
}

const TEXT_MAX = 4_000;

const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

/** Epoch seconds or milliseconds (the gateway stores both) as ISO 8601; null when unknown. */
export function isoTime(value: unknown): string | null {
  const n = num(value);
  if (n === null || n <= 0) return null;
  return new Date(n < 1e12 ? n * 1000 : n).toISOString();
}

const phoneOf = (jid: string | null): string | null => (jid && /^\d{8,15}@c\.us$/.test(jid) ? jid.split('@')[0] : null);

/** A row of `GET /messages/{chatId}/history` (ChatHistoryMessageDto). */
export function fromLive(raw: unknown, chatId: string): HistoryMessage {
  const row = obj(raw);
  const contact = obj(row.contact);
  const media = obj(row.media);
  const quoted = obj(row.quotedMessage);
  const fromMe = row.fromMe === true;
  const senderId = str(row.author) ?? (fromMe ? null : str(row.from));
  return {
    id: str(row.id) ?? '',
    chat_id: str(row.chatId) ?? chatId,
    direction: fromMe ? 'OUT' : 'IN',
    sender_id: senderId,
    sender_name: str(contact.name) ?? str(contact.pushName),
    sender_phone: str(row.senderPhone) ?? str(contact.number) ?? phoneOf(senderId),
    type: str(row.type) ?? 'unknown',
    text: (str(row.body) ?? '').slice(0, TEXT_MAX),
    timestamp: isoTime(row.timestamp),
    quoted_id: str(quoted.id),
    quoted_text: str(quoted.body)?.slice(0, 500) ?? null,
    mentions: Array.isArray(row.mentionedIds) ? row.mentionedIds.filter((m): m is string => typeof m === 'string') : [],
    forwarded: row.isForwarded === true,
    has_media: Object.keys(media).length > 0,
    media_mime_type: str(media.mimetype),
    media_file_name: str(media.filename),
    media_size_bytes: num(media.sizeBytes),
    delivery_status: null,
    reactions: [],
  };
}

/** A row of `GET /messages` (MessageListItemDto), the gateway's own store. */
export function fromStore(raw: unknown): HistoryMessage {
  const row = obj(raw);
  const outgoing = row.direction === 'outgoing';
  const metadata = obj(row.metadata);
  const quoted = obj(metadata.quotedMessage);
  const senderId = str(row.author) ?? (outgoing ? null : str(row.from));
  return {
    id: str(row.waMessageId) ?? str(row.id) ?? '',
    chat_id: str(row.chatId) ?? '',
    direction: outgoing ? 'OUT' : 'IN',
    sender_id: senderId,
    sender_name: str(metadata.pushName) ?? str(metadata.senderName),
    sender_phone: phoneOf(senderId),
    type: str(row.type) ?? 'unknown',
    text: (str(row.body) ?? '').slice(0, TEXT_MAX),
    timestamp: isoTime(row.timestamp),
    quoted_id: str(quoted.id),
    quoted_text: str(quoted.body)?.slice(0, 500) ?? null,
    mentions: Array.isArray(metadata.mentionedIds) ? metadata.mentionedIds.filter((m): m is string => typeof m === 'string') : [],
    forwarded: metadata.isForwarded === true,
    has_media: !!str(row.mediaMimetype) || !!str(row.mediaPath),
    media_mime_type: str(row.mediaMimetype),
    media_file_name: null,
    media_size_bytes: null,
    delivery_status: str(row.status),
    reactions: [],
  };
}

/** A CRM message row (WaLeadMessage): what Duncit recorded when the gateway was last read. */
export interface CrmMessageRow {
  gateway_message_id?: string | null;
  chat_jid: string;
  group_jid?: string | null;
  phone: string;
  direction: 'IN' | 'OUT';
  kind: string;
  text: string;
  has_media?: boolean | null;
  mime_type?: string | null;
  file_name?: string | null;
  status: string;
  sent_by_name?: string | null;
  sent_at: Date;
}

export function fromCrm(row: CrmMessageRow): HistoryMessage {
  return {
    id: row.gateway_message_id ?? '',
    chat_id: row.group_jid ?? row.chat_jid,
    direction: row.direction,
    sender_id: row.direction === 'IN' ? `${row.phone}@c.us` : null,
    sender_name: row.direction === 'OUT' ? (row.sent_by_name ?? null) : null,
    sender_phone: row.direction === 'IN' ? row.phone : null,
    type: row.kind.toLowerCase(),
    text: row.text.slice(0, TEXT_MAX),
    timestamp: new Date(row.sent_at).toISOString(),
    quoted_id: null,
    quoted_text: null,
    mentions: [],
    forwarded: false,
    has_media: !!row.has_media,
    media_mime_type: row.mime_type ?? null,
    media_file_name: row.file_name ?? null,
    media_size_bytes: null,
    delivery_status: row.status.toLowerCase(),
    reactions: [],
  };
}
