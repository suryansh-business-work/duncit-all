import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { WaUserLeadModel, type WaUserLeadDoc } from './whatsapp.model';
import {
  WA_SEND_KINDS,
  WaLeadMessageModel,
  type WaLeadMessageDoc,
  type WaSendKind,
} from './whatsapp.model.ops';
import { createWaClient, type GatewaySent, type WaClient } from './whatsapp.client';
import { whatsappService } from './whatsapp.service';
import { normalizePhone } from './whatsapp.phone';
import { classifyGatewayError, errorText, waLogs } from './whatsapp.logs';
import { chatIdOf, syncPersonMessages } from './whatsapp.ingest';
import { getSafety, sendUsage, waSafety } from './whatsapp.safety';

/** Sending and reading messages on the linked WhatsApp number. */
const KEY = 'default';
export const MESSAGE_LIMITS = { text: 4_096, caption: 1_024, fileName: 255 } as const;
const PAGE_MAX = 100;
const DUPLICATE_KEY = 11000;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export interface SendInput {
  phone: string;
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
export function checkContent(input: Omit<SendInput, 'phone'>): Omit<ReadySend, 'phone'> {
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
  error: m.error ?? null,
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

/** Send one checked message and record it, whatever happens. Never throws for a gateway failure. */
export async function deliver(send: ReadySend, by: Sender, broadcastId: Types.ObjectId | null = null): Promise<SendResult> {
  const conn = await whatsappService.getConnection();
  const client = createWaClient(conn.base_url, conn.api_key);
  const now = new Date();
  const before = await WaLeadMessageModel.exists({ connection_key: KEY, phone: send.phone, group_jid: null, status: { $ne: 'FAILED' } });
  const doc = await WaLeadMessageModel.create({
    connection_key: KEY,
    phone: send.phone,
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
    await waSafety.noteSuccess();
    return { ok: true, message: { ...doc.toObject(), status: 'SENT', gateway_message_id: gatewayId ?? null } };
  } catch (error) {
    const { code } = classifyGatewayError(error);
    const reason = errorText(error).slice(0, 500);
    await WaLeadMessageModel.updateOne({ _id: doc._id }, { $set: { status: 'FAILED', error: reason } });
    if (code === 'NUMBER_UNREACHABLE') {
      await WaUserLeadModel.updateOne({ connection_key: KEY, phone: send.phone }, { $set: { number_status: 'NOT_ON_WHATSAPP', number_checked_at: now } });
    }
    await waLogs.error('send', error, 'A message could not be sent.');
    const streak = await waSafety.noteFailure();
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
async function assertMayWrite(phone: string): Promise<void> {
  const lead = await WaUserLeadModel.findOne({ connection_key: KEY, phone }).select('opted_out_at last_received_at').lean();
  if (!lead?.opted_out_at) return;
  if (lead.last_received_at && lead.last_received_at > lead.opted_out_at) return;
  throw badInput('This person asked not to get messages. You can write again after they message you.');
}

async function assertMaySend(): Promise<void> {
  const conn = await whatsappService.getConnection();
  if (conn.status !== 'CONNECTED') throw badInput('Connect the WhatsApp number first, then send.');
  const [safety, usage] = await Promise.all([getSafety(), sendUsage()]);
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
    await assertMaySend();
    const lead = await WaUserLeadModel.findOne({ connection_key: KEY, phone }).select('name push_name city area source_groups').lean<WaUserLeadDoc>();
    const result = await deliver({ ...content, phone, text: personalise(content.text, lead) }, by);
    return toMessage(result.message);
  },

  async list(rawPhone: string, scope?: string | null, page?: number | null, pageSize?: number | null) {
    const phone = requirePhone(rawPhone);
    const size = Math.min(PAGE_MAX, Math.max(1, Math.trunc(pageSize ?? 50)));
    const at = Math.max(1, Math.trunc(page ?? 1));
    const filter = { connection_key: KEY, phone, ...scopeFilter(scope) };
    const [items, total] = await Promise.all([
      WaLeadMessageModel.find(filter).sort({ sent_at: -1, _id: -1 }).skip((at - 1) * size).limit(size).lean<WaLeadMessageDoc[]>(),
      WaLeadMessageModel.countDocuments(filter),
    ]);
    return { items: items.map(toMessage), total, page: at, page_size: size };
  },

  async sync(rawPhone: string): Promise<number> {
    const phone = requirePhone(rawPhone);
    try {
      return await syncPersonMessages(phone);
    } catch (error) {
      await waLogs.error('messages', error, 'Reading a chat from WhatsApp failed.');
      throw new GraphQLError(errorText(error) || 'The chat could not be read.');
    }
  },

  async media(id: string) {
    const message = await WaLeadMessageModel.findOne({ _id: id, connection_key: KEY }).lean<WaLeadMessageDoc>();
    if (!message?.has_media || !message.gateway_message_id) return null;
    const conn = await whatsappService.getConnection();
    const client = createWaClient(conn.base_url, conn.api_key);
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
    const conn = await whatsappService.getConnection();
    if (conn.status !== 'CONNECTED') return null;
    const client = createWaClient(conn.base_url, conn.api_key);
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

/** True when the number is on WhatsApp; the answer is kept on the lead. */
export async function checkAndSave(phone: string): Promise<boolean> {
  const conn = await whatsappService.getConnection();
  const client = createWaClient(conn.base_url, conn.api_key);
  const exists = await client.checkNumber(conn.session_id, phone);
  await WaUserLeadModel.updateOne(
    { connection_key: KEY, phone },
    { $set: { number_status: exists ? 'ON_WHATSAPP' : 'NOT_ON_WHATSAPP', number_checked_at: new Date() } }
  );
  return exists;
}
