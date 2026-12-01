import { inSequence } from '@utils/in-sequence';
import { WaContactModel, WaUserLeadModel } from './whatsapp.model';
import {
  WaLeadMessageModel,
  WaRecipientModel,
  WaSafetyModel,
  type WaMessageKind,
} from './whatsapp.model.ops';
import {
  MESSAGES_PAGE,
  type GatewayHistoryMessage,
  type GatewayStoredMessage,
  type WaClient,
} from './whatsapp.client';
import { gatewayClient } from './whatsapp.gateway';
import { connectedAccounts } from './whatsapp.accounts';
import type { WaConnectionRow } from './whatsapp.service';
import { accountState, getSafety } from './whatsapp.safety';
import { bulkUpdate } from './whatsapp.bulk';
import { normalizePhone } from './whatsapp.phone';
import { errorText, waLogs } from './whatsapp.logs';

/**
 * Reading messages into the CRM: a group's recent messages (for members' names and what they write),
 * one person's chat, and — every minute while connected — whatever is new on each linked account. A
 * reply updates its lead and its bulk-send row, and a reply that asks to stop sets the lead's opt-out.
 */
const KEY = 'default';
const HOUR_MS = 60 * 60 * 1000;
const FIRST_LOOKBACK_MS = 24 * HOUR_MS;
/** Each read starts a little before the last one ended, so delivery ticks of recent messages are seen. */
const OVERLAP_MS = 10 * 60 * 1000;
const MAX_PAGES = 10;
const TEXT_MAX = 4_096;
/** An opt-out is a short message; a long one that merely contains "stop" is a conversation. */
const OPT_OUT_MAX_CHARS = 40;

const KINDS: Readonly<Record<string, WaMessageKind>> = {
  text: 'TEXT',
  chat: 'TEXT',
  image: 'IMAGE',
  video: 'VIDEO',
  audio: 'AUDIO',
  voice: 'AUDIO',
  ptt: 'AUDIO',
  document: 'DOCUMENT',
};
export const messageKind = (type: string | undefined): WaMessageKind => KINDS[String(type ?? '').toLowerCase()] ?? 'OTHER';

const STATUSES: Readonly<Record<string, string>> = { sent: 'SENT', delivered: 'DELIVERED', read: 'READ', failed: 'FAILED' };

/** One message ready to be stored, whichever gateway shape it came from. */
export interface IncomingWaMessage {
  id: string;
  /** Id of the person: the author in a group, the other side of a direct chat. */
  person_jid: string;
  phone: string;
  chat_jid: string;
  group: { jid: string; name: string } | null;
  direction: 'IN' | 'OUT';
  kind: WaMessageKind;
  text: string;
  mime_type: string | null;
  file_name: string | null;
  sent_at: Date;
  push_name: string;
  status: string;
}

const isGroupJid = (jid: string): boolean => jid.endsWith('@g.us');
const isPersonJid = (jid: string): boolean => jid.endsWith('@c.us') || jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid');

function phoneOf(...candidates: (string | null | undefined)[]): string {
  for (const candidate of candidates) {
    const raw = String(candidate ?? '');
    if (raw.endsWith('@lid') || raw.endsWith('@g.us')) continue;
    const { valid, phone } = normalizePhone(raw.split('@')[0]);
    if (valid) return phone;
  }
  return '';
}

/** Gateway times are epoch seconds; a value already in milliseconds is left alone. */
export function toDate(timestamp: number | undefined): Date {
  const value = Number(timestamp ?? 0);
  if (Number.isNaN(value) || value <= 0) return new Date();
  return new Date(value > 1e12 ? value : value * 1000);
}

function fromHistory(m: GatewayHistoryMessage, group: { jid: string; name: string } | null): IncomingWaMessage | null {
  const chat = m.chatId || (m.fromMe ? m.to : m.from) || '';
  const person = group ? m.author || m.contact?.id || '' : chat;
  if (!m.id || !isPersonJid(person)) return null;
  return {
    id: m.id,
    person_jid: person,
    phone: phoneOf(person, m.senderPhone, m.contact?.id === person ? m.contact?.number : null),
    chat_jid: group?.jid ?? chat,
    group,
    direction: m.fromMe ? 'OUT' : 'IN',
    kind: messageKind(m.type),
    text: String(m.body ?? '').slice(0, TEXT_MAX),
    mime_type: m.media?.mimetype || null,
    file_name: m.media?.filename || null,
    sent_at: toDate(m.timestamp),
    push_name: m.fromMe ? '' : (m.contact?.pushName ?? m.contact?.name ?? ''),
    status: m.fromMe ? 'SENT' : 'RECEIVED',
  };
}

function fromStored(m: GatewayStoredMessage): IncomingWaMessage | null {
  const chat = m.chatId ?? '';
  const out = m.direction === 'outgoing';
  const grouped = isGroupJid(chat);
  const person = grouped ? (m.author ?? '') : chat;
  if (!m.waMessageId || !isPersonJid(person) || (grouped && out)) return null;
  return {
    id: m.waMessageId,
    person_jid: person,
    phone: phoneOf(person),
    chat_jid: chat,
    group: grouped ? { jid: chat, name: m.chatName ?? '' } : null,
    direction: out ? 'OUT' : 'IN',
    kind: messageKind(m.type),
    text: String(m.body ?? '').slice(0, TEXT_MAX),
    mime_type: m.metadata?.media?.mimetype || null,
    file_name: m.metadata?.media?.filename || null,
    sent_at: toDate(m.timestamp),
    push_name: '',
    status: out ? (STATUSES[String(m.status ?? '')] ?? 'SENT') : 'RECEIVED',
  };
}

/** Numbers of privacy-id authors that an extraction already linked to a contact. */
async function fillPhones(messages: IncomingWaMessage[]): Promise<void> {
  const unknown = messages.filter((m) => !m.phone);
  if (unknown.length === 0) return;
  const contacts = await WaContactModel.find({
    connection_key: KEY,
    contact_jid: { $in: [...new Set(unknown.map((m) => m.person_jid))] },
    phone: { $ne: '' },
  })
    .select('contact_jid phone')
    .lean();
  const byJid = new Map(contacts.map((c) => [c.contact_jid, c.phone]));
  for (const m of unknown) m.phone = byJid.get(m.person_jid) ?? '';
}

/** Store the messages not stored before, under the account they are on; returns only those. */
async function storeNew(messages: IncomingWaMessage[], accountPhone: string | null): Promise<IncomingWaMessage[]> {
  const usable = [...new Map(messages.filter((m) => m.phone).map((m) => [m.id, m])).values()];
  if (usable.length === 0) return [];
  const res = await bulkUpdate(
    WaLeadMessageModel,
    usable.map((m) => ({
      updateOne: {
        filter: { connection_key: KEY, gateway_message_id: m.id },
        update: {
          $setOnInsert: {
            phone: m.phone,
            account_phone: accountPhone,
            chat_jid: m.chat_jid,
            group_jid: m.group?.jid ?? null,
            group_name: m.group?.name ?? '',
            direction: m.direction,
            kind: m.kind,
            text: m.text,
            mime_type: m.mime_type,
            file_name: m.file_name,
            has_media: m.kind !== 'TEXT' && m.kind !== 'OTHER',
            status: m.status,
            sent_at: m.sent_at,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  const created = new Set(Object.keys(res.upsertedIds).map(Number));
  return usable.filter((_, index) => created.has(index));
}

/** Delivery and read ticks of messages the CRM already holds. Never moves a status backwards. */
async function saveTicks(messages: IncomingWaMessage[]): Promise<void> {
  const delivered = messages.filter((m) => m.direction === 'OUT' && m.status === 'DELIVERED').map((m) => m.id);
  const read = messages.filter((m) => m.direction === 'OUT' && m.status === 'READ').map((m) => m.id);
  const mark = (ids: string[], from: string[], status: string) =>
    ids.length > 0
      ? WaLeadMessageModel.updateMany({ connection_key: KEY, gateway_message_id: { $in: ids }, status: { $in: from } }, { $set: { status } })
      : null;
  await Promise.all([mark(delivered, ['SENT'], 'DELIVERED'), mark(read, ['SENT', 'DELIVERED'], 'READ')]);
}

async function nameContacts(messages: IncomingWaMessage[]): Promise<void> {
  const names = new Map<string, string>();
  for (const m of messages) if (m.push_name.trim()) names.set(m.person_jid, m.push_name.trim());
  if (names.size === 0) return;
  await bulkUpdate(
    WaContactModel,
    [...names].flatMap(([jid, name]) => [
      { updateOne: { filter: { connection_key: KEY, contact_jid: jid }, update: { $set: { push_name: name } } } },
      {
        updateOne: {
          filter: { connection_key: KEY, contact_jid: jid, display_name: { $in: ['', null] } },
          update: { $set: { display_name: name, has_name: true } },
        },
      },
    ]),
    { ordered: true }
  );
}

interface PersonTotals {
  inDirect: number;
  outDirect: number;
  inGroups: number;
  last: IncomingWaMessage;
  lastIn: Date | null;
  pushName: string;
}

function totalsByPhone(messages: IncomingWaMessage[]): Map<string, PersonTotals> {
  const totals = new Map<string, PersonTotals>();
  for (const m of messages) {
    const t = totals.get(m.phone) ?? { inDirect: 0, outDirect: 0, inGroups: 0, last: m, lastIn: null, pushName: '' };
    if (m.group) t.inGroups += 1;
    else if (m.direction === 'IN') t.inDirect += 1;
    else t.outDirect += 1;
    if (m.sent_at >= t.last.sent_at) t.last = m;
    if (!m.group && m.direction === 'IN' && (!t.lastIn || m.sent_at > t.lastIn)) t.lastIn = m.sent_at;
    t.pushName = m.push_name.trim() || t.pushName;
    totals.set(m.phone, t);
  }
  return totals;
}

async function updateContacts(totals: Map<string, PersonTotals>): Promise<void> {
  await bulkUpdate(
    WaContactModel,
    [...totals].map(([phone, t]) => ({
      updateMany: {
        filter: { connection_key: KEY, phone },
        update: {
          $inc: { messages_count: t.inDirect + t.inGroups },
          $max: { last_message_at: t.last.sent_at },
          $set: { last_message_text: t.last.text.slice(0, 300) },
        },
      },
    })),
    { ordered: false }
  );
}

function leadUpdate(t: PersonTotals) {
  return {
    $inc: { messages_received: t.inDirect, messages_sent: t.outDirect, group_messages: t.inGroups },
    $max: {
      last_message_at: t.last.sent_at,
      ...(t.lastIn ? { last_received_at: t.lastIn } : {}),
      ...(t.outDirect > 0 ? { last_sent_at: t.last.sent_at } : {}),
    },
    $set: {
      last_message_text: t.last.text.slice(0, 300),
      ...(t.pushName ? { push_name: t.pushName } : {}),
      ...(t.inDirect > 0 ? { has_replied: true } : {}),
    },
  };
}

async function updateLeads(totals: Map<string, PersonTotals>): Promise<void> {
  const replied = [...totals].filter(([, t]) => t.inDirect > 0).map(([phone]) => phone);
  await bulkUpdate(
    WaUserLeadModel,
    [...totals].map(([phone, t]) => ({ updateOne: { filter: { connection_key: KEY, phone }, update: leadUpdate(t) } })),
    { ordered: false }
  );
  if (replied.length === 0) return;
  await WaUserLeadModel.updateMany(
    { connection_key: KEY, phone: { $in: replied }, stage: { $in: ['NEW', 'CONTACTED', null] } },
    { $set: { stage: 'REPLIED' } }
  );
}

async function markBroadcastReplies(messages: IncomingWaMessage[]): Promise<void> {
  const replies = messages.filter((m) => m.direction === 'IN' && !m.group);
  if (replies.length === 0) return;
  await bulkUpdate(
    WaRecipientModel,
    replies.map((m) => ({
      updateMany: {
        filter: { connection_key: KEY, phone: m.phone, status: 'SENT', replied_at: null, sent_at: { $lte: m.sent_at } },
        update: { $set: { replied_at: m.sent_at } },
      },
    })),
    { ordered: false }
  );
}

/** A message without the full stops, exclamation marks and commas it ends with. */
function withoutEnding(text: string): string {
  let end = text.length;
  while (end > 0 && '.!,'.includes(text.charAt(end - 1))) end -= 1;
  return text.slice(0, end);
}

/** True when a short direct message is, or opens with, one of the opt-out words. */
export function isOptOut(text: string, keywords: readonly string[]): boolean {
  const said = withoutEnding(text.trim().toLowerCase());
  if (!said || said.length > OPT_OUT_MAX_CHARS) return false;
  return keywords.some((word) => {
    const key = word.trim().toLowerCase();
    return key !== '' && (said === key || said.startsWith(`${key} `));
  });
}

async function applyOptOuts(messages: IncomingWaMessage[]): Promise<void> {
  const replies = messages.filter((m) => m.direction === 'IN' && !m.group && m.kind === 'TEXT');
  if (replies.length === 0) return;
  const safety = await WaSafetyModel.findOne({ connection_key: KEY }).select('opt_out_keywords').lean();
  const keywords = safety?.opt_out_keywords ?? new WaSafetyModel().opt_out_keywords;
  const asked = replies.filter((m) => isOptOut(m.text, keywords));
  await inSequence(asked, async (m) => {
    await WaUserLeadModel.updateOne(
      { connection_key: KEY, phone: m.phone },
      {
        $set: {
          opted_out_at: m.sent_at,
          do_not_campaign: true,
          do_not_campaign_reason: m.text.slice(0, 100),
          do_not_campaign_at: m.sent_at,
          do_not_campaign_by: 'WHATSAPP',
        },
      }
    );
  });
}

/** Store what is new on an account and update everyone it is about. Returns how many messages were new. */
export async function ingest(messages: IncomingWaMessage[], accountPhone: string | null): Promise<number> {
  await fillPhones(messages);
  await nameContacts(messages);
  await saveTicks(messages);
  const fresh = await storeNew(messages, accountPhone);
  if (fresh.length === 0) return 0;
  const totals = totalsByPhone(fresh);
  await updateContacts(totals);
  await updateLeads(totals);
  await markBroadcastReplies(fresh);
  await applyOptOuts(fresh);
  return fresh.length;
}

export async function recordGroupMessages(
  rows: GatewayHistoryMessage[],
  group: { jid: string; name: string },
  accountPhone: string | null
): Promise<number> {
  const messages = rows
    .filter((row) => !row.fromMe)
    .map((row) => fromHistory(row, group))
    .filter((m): m is IncomingWaMessage => m !== null);
  return ingest(messages, accountPhone);
}

/** The gateway chat id of a number. */
export const chatIdOf = (phone: string): string => `${phone}@c.us`;

const PERSON_HISTORY = 100;

/** Read one person's direct chat with one account into the CRM. */
async function syncPersonOn(conn: WaConnectionRow, phone: string): Promise<number> {
  const client = await gatewayClient();
  const rows = await client.history(conn.session_id, chatIdOf(phone), PERSON_HISTORY);
  const messages = rows
    .map((row) => fromHistory(row, null))
    .filter((m): m is IncomingWaMessage => m !== null)
    // The chat was asked for by its number, so a privacy id in it is still this person.
    .map((m) => ({ ...m, phone }));
  return ingest(messages, conn.phone ?? null);
}

/**
 * Read one person's direct chats from WhatsApp into the CRM, from every account given. One account
 * that cannot be read does not hide what the others have; all of them failing is the read's failure.
 */
export async function syncPersonMessages(phone: string, accounts: WaConnectionRow[]): Promise<number> {
  const failures: unknown[] = [];
  const counts = await inSequence(accounts, async (conn) => {
    try {
      return await syncPersonOn(conn, phone);
    } catch (error) {
      failures.push(error);
      await waLogs.error('messages', error, 'Reading a chat from WhatsApp failed.', undefined, conn.key);
      return 0;
    }
  });
  if (failures.length > 0 && failures.length === accounts.length) throw new Error(errorText(failures[0]));
  return counts.reduce((sum, count) => sum + count, 0);
}

/** Direct replies from privacy ids no contact explains: ask the gateway once for the number. */
async function resolveUnknown(messages: IncomingWaMessage[], client: WaClient, sessionId: string): Promise<void> {
  await fillPhones(messages);
  const asked = [...new Set(messages.filter((m) => !m.phone && !m.group && m.direction === 'IN').map((m) => m.person_jid))];
  await inSequence(asked.slice(0, 20), async (jid) => {
    const raw = await client.resolvePhone(sessionId, jid).catch(() => null);
    const { valid, phone } = normalizePhone(raw);
    if (valid) for (const m of messages) if (m.person_jid === jid) m.phone = phone;
  });
}

/** Every message stored since a moment, page after page. */
async function readStored(client: WaClient, sessionId: string, since: number, page = 0): Promise<GatewayStoredMessage[]> {
  const batch = await client.messagesSince(sessionId, since, page * MESSAGES_PAGE);
  if (batch.length < MESSAGES_PAGE || page + 1 >= MAX_PAGES) return batch;
  return [...batch, ...(await readStored(client, sessionId, since, page + 1))];
}

/** Read everything new on one account. Returns how many messages were new. */
async function syncAccountMessages(conn: WaConnectionRow): Promise<number> {
  const state = await accountState(conn.key);
  const started = Date.now();
  const since = state.message_cursor > 0 ? state.message_cursor - OVERLAP_MS : started - FIRST_LOOKBACK_MS;
  const client = await gatewayClient();
  let rows: GatewayStoredMessage[];
  try {
    rows = await readStored(client, conn.session_id, since);
  } catch (error) {
    await waLogs.error('messages', error, 'Reading new messages failed.', undefined, conn.key);
    return 0;
  }
  const messages = rows.map(fromStored).filter((m): m is IncomingWaMessage => m !== null);
  await resolveUnknown(messages, client, conn.session_id);
  const fresh = await ingest(messages, conn.phone ?? null);
  await WaSafetyModel.updateOne({ connection_key: conn.key }, { $max: { message_cursor: started } });
  return fresh;
}

/** Read everything new on every connected account. Returns how many messages were new. */
export async function syncNewMessages(): Promise<number> {
  const accounts = await connectedAccounts();
  if (accounts.length === 0 || !(await getSafety()).sync_messages) return 0;
  const counts = await inSequence(accounts, syncAccountMessages);
  return counts.reduce((sum, count) => sum + count, 0);
}
