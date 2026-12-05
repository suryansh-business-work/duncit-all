import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { WaGroupModel, WaUserLeadModel, type WaUserLeadDoc } from './whatsapp.model';
import {
  WA_SEND_KINDS,
  WaLeadMessageModel,
  type WaLeadMessageDoc,
  type WaSendKind,
} from './whatsapp.model.ops';
import type { GatewaySent, WaClient } from './whatsapp.client';
import { gatewayClient } from './whatsapp.gateway';
import { accountAmong, connectedAccounts, primaryAccount, senderFor } from './whatsapp.accounts';
import type { WaConnectionRow } from './whatsapp.service';
import { normalizePhone } from './whatsapp.phone';
import { classifyGatewayError, errorText, waLogs } from './whatsapp.logs';
import { NOT_CONNECTED_HELP, plainProblemOrNull } from './whatsapp.problems';
import { chatIdOf, recordGroupMessages, syncPersonMessages } from './whatsapp.ingest';
import { parseChatId } from './whatsapp.chat-id';
import { inSequence } from '@utils/in-sequence';
import { getSafety, sendUsage, waSafety } from './whatsapp.safety';

/** Sending and reading messages on the linked WhatsApp numbers. */
const KEY = 'default';
export const MESSAGE_LIMITS = { text: 4_096, caption: 1_024, fileName: 255 } as const;
const PAGE_MAX = 100;
const DUPLICATE_KEY = 11000;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export interface SendInput {
  phone: string;
  /** The account to send from; left out, the one that already talks with the person. */
  account_id?: string | null;
  kind: string;
  text?: string | null;
  media_url?: string | null;
  file_name?: string | null;
  mime_type?: string | null;
}

export interface ReadySend {
  phone: string;
  kind: WaSendKind;
  text: string;
  media_url: string | null;
  file_name: string | null;
  mime_type: string | null;
}

function checkMediaUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw badInput('The file link is not a valid address.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw badInput('The file link must be a plain https address.');
  return url.toString();
}

/** The content of a message, checked: text alone, or one file with an optional caption. */
export function checkContent(input: Omit<SendInput, 'phone' | 'account_id'>): Omit<ReadySend, 'phone'> {
  const kind = WA_SEND_KINDS.find((k) => k === input.kind);
  if (!kind) throw badInput(`The kind must be one of ${WA_SEND_KINDS.join(', ')}.`);
  const text = (input.text ?? '').trim();
  if (kind === 'TEXT') {
    if (!text) throw badInput('Write a message first.');
    if (text.length > MESSAGE_LIMITS.text) throw badInput(`A message takes up to ${MESSAGE_LIMITS.text} characters.`);
    return { kind, text, media_url: null, file_name: null, mime_type: null };
  }
  if (!input.media_url) throw badInput('Add the file to send.');
  if (text.length > MESSAGE_LIMITS.caption) throw badInput(`A caption takes up to ${MESSAGE_LIMITS.caption} characters.`);
  return {
    kind,
    text,
    media_url: checkMediaUrl(input.media_url),
    file_name: input.file_name?.trim().slice(0, MESSAGE_LIMITS.fileName) || null,
    mime_type: input.mime_type?.trim().slice(0, 100) || null,
  };
}

type Vars = Pick<WaUserLeadDoc, 'name' | 'push_name' | 'city' | 'area' | 'source_groups'>;

/** What a placeholder stands for; unknown names stay empty. */
function variable(key: string, lead: Vars | null): string {
  const name = (lead?.name || lead?.push_name || '').trim();
  const values: Record<string, string> = {
    name,
    first_name: name.split(/\s+/)[0],
    city: lead?.city ?? '',
    area: lead?.area ?? '',
    group: lead?.source_groups?.[0]?.name ?? '',
  };
  return Object.hasOwn(values, key) ? values[key] : '';
}

/** Fill {{name}}, {{first_name}}, {{city}}, {{area}} and {{group}}; {{name|there}} falls back to "there". */
export function personalise(text: string, lead: Vars | null): string {
  return text
    .replaceAll(/\{\{([a-z_]{1,20})(?:\|([^{}]{0,60}))?\}\}/g, (_all, key: string, fallback?: string) => variable(key, lead) || (fallback ?? ''))
    .replaceAll(/[ \t]{2,}/g, ' ')
    .trim();
}

export const toMessage = (m: WaLeadMessageDoc) => ({
  id: String(m._id),
  phone: m.phone,
  account_phone: m.account_phone || null,
  chat_jid: m.chat_jid,
  group_jid: m.group_jid ?? null,
  group_name: m.group_name || null,
  direction: m.direction,
  kind: m.kind,
  text: m.text,
  media_url: m.media_url ?? null,
  file_name: m.file_name ?? null,
  mime_type: m.mime_type ?? null,
  has_media: !!m.has_media,
  status: m.status,
  error: plainProblemOrNull(m.error),
  sent_by_name: m.sent_by_name || null,
  broadcast_id: m.broadcast_id ? String(m.broadcast_id) : null,
  sent_at: new Date(m.sent_at).toISOString(),
});

const GATEWAY_KIND = { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio', DOCUMENT: 'document' } as const;

function callGateway(client: WaClient, sessionId: string, send: ReadySend): Promise<GatewaySent | null> {
  const chatId = chatIdOf(send.phone);
  if (send.kind === 'TEXT') return client.sendText(sessionId, chatId, send.text);
  return client.sendMedia(sessionId, GATEWAY_KIND[send.kind], {
    chatId,
    url: send.media_url,
    ...(send.mime_type ? { mimetype: send.mime_type } : {}),
    ...(send.file_name ? { filename: send.file_name } : {}),
    ...(send.text ? { caption: send.text } : {}),
  });
}

/** Keep the gateway's id on our row; the message sync may have stored the same message a moment earlier. */
async function saveGatewayId(id: Types.ObjectId, gatewayId: string): Promise<void> {
  const set = () => WaLeadMessageModel.updateOne({ _id: id }, { $set: { gateway_message_id: gatewayId } });
  try {
    await set();
  } catch (error) {
    if ((error as { code?: number }).code !== DUPLICATE_KEY) throw error;
    await WaLeadMessageModel.deleteOne({ connection_key: KEY, gateway_message_id: gatewayId, _id: { $ne: id } });
    await set();
  }
}

async function noteSent(send: ReadySend, at: Date): Promise<void> {
  await WaUserLeadModel.updateOne(
    { connection_key: KEY, phone: send.phone },
    {
      $inc: { messages_sent: 1 },
      $set: { last_sent_at: at, last_message_at: at, last_message_text: send.text.slice(0, 300), number_status: 'ON_WHATSAPP' },
    }
  );
  await WaUserLeadModel.updateOne({ connection_key: KEY, phone: send.phone, stage: { $in: ['NEW', null] } }, { $set: { stage: 'CONTACTED' } });
}

export interface Sender {
  id: string | null;
  name: string;
}

/** A failure carries its reason, its log code and how many sends failed in a row, this one included. */
export type SendResult = { message: WaLeadMessageDoc } & ({ ok: true } | { ok: false; reason: string; code: string; streak: number });

/** Send one checked message from an account and record it, whatever happens. Never throws for a gateway failure. */
export async function deliver(
  conn: WaConnectionRow,
  send: ReadySend,
  by: Sender,
  broadcastId: Types.ObjectId | null = null
): Promise<SendResult> {
  const client = await gatewayClient();
  const now = new Date();
  const before = await WaLeadMessageModel.exists({ connection_key: KEY, phone: send.phone, group_jid: null, status: { $ne: 'FAILED' } });
  const doc = await WaLeadMessageModel.create({
    connection_key: KEY,
    phone: send.phone,
    account_phone: conn.phone ?? null,
    chat_jid: chatIdOf(send.phone),
    direction: 'OUT',
    kind: send.kind,
    text: send.text,
    media_url: send.media_url,
    file_name: send.file_name,
    mime_type: send.mime_type,
    status: 'SENDING',
    sent_by: by.id,
    sent_by_name: by.name,
    broadcast_id: broadcastId,
    is_first_contact: before === null,
    sent_at: now,
  });
  try {
    const sent = await callGateway(client, conn.session_id, send);
    const gatewayId = sent?.messageId ?? sent?.id;
    if (gatewayId) await saveGatewayId(doc._id, gatewayId);
    await WaLeadMessageModel.updateOne({ _id: doc._id }, { $set: { status: 'SENT' } });
    await noteSent(send, now);
    await waSafety.noteSuccess(conn.key);
    return { ok: true, message: { ...doc.toObject(), status: 'SENT', gateway_message_id: gatewayId ?? null } };
  } catch (error) {
    const { code } = classifyGatewayError(error);
    const reason = errorText(error).slice(0, 500);
    await WaLeadMessageModel.updateOne({ _id: doc._id }, { $set: { status: 'FAILED', error: reason } });
    if (code === 'NUMBER_UNREACHABLE') {
      await WaUserLeadModel.updateOne({ connection_key: KEY, phone: send.phone }, { $set: { number_status: 'NOT_ON_WHATSAPP', number_checked_at: now } });
    }
    await waLogs.error('send', error, 'A message could not be sent.', undefined, conn.key);
    const streak = await waSafety.noteFailure(conn.key);
    return { ok: false, message: { ...doc.toObject(), status: 'FAILED', error: reason }, reason, code, streak };
  }
}

/** A number from a form, or a refusal that says what is wrong with it. */
export function requirePhone(raw: string | null | undefined): string {
  const { valid, phone } = normalizePhone(raw);
  if (!valid) throw badInput('Enter a valid phone number (8–15 digits, with country code).');
  return phone;
}

/** Someone who asked to stop may be answered only after they write again. */
/** Refuses a person who opted out and has not written since. Also used by the WhatsApp bots. */
export async function assertMayWrite(phone: string): Promise<void> {
  const lead = await WaUserLeadModel.findOne({ connection_key: KEY, phone }).select('opted_out_at last_received_at').lean();
  if (!lead?.opted_out_at) return;
  if (lead.last_received_at && lead.last_received_at > lead.opted_out_at) return;
  throw badInput('This person asked not to get messages. You can write again after they message you.');
}

/** Refuses an account that is not connected or has used today's limit. Also used by the WhatsApp bots. */
export async function assertMaySend(conn: WaConnectionRow): Promise<void> {
  if (conn.status !== 'CONNECTED') throw badInput(NOT_CONNECTED_HELP);
  const [safety, usage] = await Promise.all([getSafety(), sendUsage(conn)]);
  if (usage.sent_today >= safety.daily_limit) throw badInput('Today’s sending limit is reached. Raise it in Sending limits or try tomorrow.');
}

function scopeFilter(scope: string | null | undefined): Record<string, unknown> {
  if (scope === 'GROUPS') return { group_jid: { $ne: null } };
  return scope === 'ALL' ? {} : { group_jid: null };
}

export const waMessages = {
  /** One message written by a person in the console. */
  async send(input: SendInput, by: Sender) {
    const phone = requirePhone(input.phone);
    const content = checkContent(input);
    await assertMayWrite(phone);
    const lead = await WaUserLeadModel.findOne({ connection_key: KEY, phone })
      .select('name push_name city area source_groups source_account')
      .lean<WaUserLeadDoc>();
    const conn = await senderFor(phone, input.account_id, lead?.source_account);
    await assertMaySend(conn);
    const result = await deliver(conn, { ...content, phone, text: personalise(content.text, lead) }, by);
    return toMessage(result.message);
  },

  /** A person's messages by their number, or a whole group's by its `@g.us` id (every sender; `scope` is ignored). */
  async list(rawPhone: string, scope?: string | null, page?: number | null, pageSize?: number | null) {
    const size = Math.min(PAGE_MAX, Math.max(1, Math.trunc(pageSize ?? 50)));
    const at = Math.max(1, Math.trunc(page ?? 1));
    const group = groupOf(rawPhone);
    const filter = group ? { connection_key: KEY, group_jid: group } : { connection_key: KEY, phone: requirePhone(rawPhone), ...scopeFilter(scope) };
    const [items, total] = await Promise.all([
      WaLeadMessageModel.find(filter).sort({ sent_at: -1, _id: -1 }).skip((at - 1) * size).limit(size).lean<WaLeadMessageDoc[]>(),
      WaLeadMessageModel.countDocuments(filter),
    ]);
    return { items: items.map(toMessage), total, page: at, page_size: size };
  },

  async sync(rawPhone: string): Promise<number> {
    const group = groupOf(rawPhone);
    if (group) return syncGroup(group);
    const phone = requirePhone(rawPhone);
    try {
      const connected = await connectedAccounts();
      return await syncPersonMessages(phone, connected.length > 0 ? connected : [await primaryAccount()]);
    } catch (error) {
      throw new GraphQLError(errorText(error) || 'The chat could not be read.');
    }
  },

  async media(id: string) {
    const message = await WaLeadMessageModel.findOne({ _id: id, connection_key: KEY }).lean<WaLeadMessageDoc>();
    if (!message?.has_media || !message.gateway_message_id) return null;
    const conn = await accountAmong(message.account_phone ? [message.account_phone] : []);
    const client = await gatewayClient();
    try {
      return await client.messageMedia(conn.session_id, message.chat_jid, message.gateway_message_id);
    } catch (error) {
      // The gateway keeps media for a while only; a file it no longer holds is an answer, not a failure.
      if (errorText(error).includes('(404)')) return null;
      throw new GraphQLError(errorText(error));
    }
  },

  async profilePicture(rawPhone: string): Promise<string | null> {
    const phone = requirePhone(rawPhone);
    const conn = await primaryAccount();
    if (conn.status !== 'CONNECTED') return null;
    const client = await gatewayClient();
    return client.profilePicture(conn.session_id, chatIdOf(phone)).catch(() => null);
  },

  /** Ask WhatsApp whether a lead's number is registered, and remember the answer. */
  async checkNumber(id: string) {
    const lead = await WaUserLeadModel.findOne({ _id: id, connection_key: KEY }).lean<WaUserLeadDoc>();
    if (!lead) return null;
    await checkAndSave(lead.phone);
    return WaUserLeadModel.findById(id).lean<WaUserLeadDoc>();
  },
};

/** The group a `phone` argument names by its JID; null for a number. */
function groupOf(raw: string | null | undefined): string | null {
  const chat = parseChatId(raw);
  return chat?.kind === 'GROUP' ? chat.jid : null;
}

const GROUP_HISTORY = 100;

/** Read a group's latest messages into the CRM from the accounts in it (else every connected one). */
async function syncGroup(jid: string): Promise<number> {
  const group = await WaGroupModel.findOne({ connection_key: KEY, group_jid: jid }).select('name accounts').lean();
  const members = new Set((group?.accounts ?? []).map((a) => a.phone).filter((p): p is string => !!p));
  const connected = await connectedAccounts();
  const readers = connected.filter((conn) => conn.phone && members.has(conn.phone));
  const accounts = readers.length > 0 ? readers : connected;
  if (accounts.length === 0) throw badInput(NOT_CONNECTED_HELP);
  const client = await gatewayClient();
  const failures: unknown[] = [];
  const counts = await inSequence(accounts, async (conn) => {
    try {
      const rows = await client.history(conn.session_id, jid, GROUP_HISTORY);
      return await recordGroupMessages(rows, { jid, name: group?.name ?? '' }, conn.phone ?? null);
    } catch (error) {
      failures.push(error);
      await waLogs.error('messages', error, 'Reading a group chat from WhatsApp failed.', undefined, conn.key);
      return 0;
    }
  });
  if (failures.length === accounts.length) throw new GraphQLError(errorText(failures[0]) || 'The group chat could not be read.');
  return counts.reduce((sum, count) => sum + count, 0);
}

/** True when the number is on WhatsApp; the answer is kept on the lead. */
export async function checkAndSave(phone: string, account?: WaConnectionRow): Promise<boolean> {
  const conn = account ?? (await primaryAccount());
  const client = await gatewayClient();
  const exists = await client.checkNumber(conn.session_id, phone);
  await WaUserLeadModel.updateOne(
    { connection_key: KEY, phone },
    { $set: { number_status: exists ? 'ON_WHATSAPP' : 'NOT_ON_WHATSAPP', number_checked_at: new Date() } }
  );
  return exists;
}
