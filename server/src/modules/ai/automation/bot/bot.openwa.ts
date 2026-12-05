import { logs } from '@observability/log';
import { WaLeadMessageModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { AutomationFlowModel } from '../automation.model';
import { inboundWhatsapp } from '../automation.inbound';
import { BOT_SENDER_PREFIX } from './bot.send';
import { BOT_ECHO_MS, chatState, noteHuman, type ChatRef } from './bot.state';
import { recordBotEvent } from './bot.events';
import type { BotIgnoreReason } from './bot.model';

/**
 * Where OpenWA's webhook meets the bots.
 *
 * A `message.received` from a person in a one-to-one chat goes to the bots on
 * the number it reached. A `message.sent` from the number itself is checked a
 * few seconds later: if it is not a bot's own send, a person wrote in the chat
 * (in the CRM or on the phone) and the bots there step back.
 *
 * Nothing here runs for a number no ACTIVE OpenWA bot is switched on for, so a
 * CRM number without a bot behaves exactly as it did before bots existed.
 */

/** Long enough for `deliver` to have stored the gateway id of a bot's own send. */
export const ECHO_CHECK_DELAY_MS = 5_000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const digits = (value: unknown): string => text(value).split('@')[0].replaceAll(/\D/g, '');

/** A one-to-one chat with a phone-number id; groups, channels, status and broadcasts are not conversations. */
function isPersonalChat(data: Record<string, unknown>): boolean {
  if (data.isGroup === true || data.isStatusBroadcast === true) return false;
  if (typeof data.kind === 'string' && data.kind !== 'individual') return false;
  const chat = text(data.chatId) || text(data.from);
  return !chat.endsWith('@g.us') && !chat.endsWith('@newsletter') && !chat.endsWith('@broadcast');
}

/** The sender's number: a privacy-id sender carries it in `senderPhone` when the gateway could resolve it. */
function senderOf(data: Record<string, unknown>): string {
  if (data.isLidSender === true || text(data.from).endsWith('@lid')) return digits(data.senderPhone);
  return digits(data.from);
}

export type ParsedOpenWa = { from: string; name: string; text: string } | { ignore: BotIgnoreReason; from: string };

export function parseOpenWaMessage(data: unknown): ParsedOpenWa | null {
  if (!isRecord(data) || data.fromMe === true) return null;
  if (!isPersonalChat(data)) return { ignore: 'GROUP_OR_STATUS', from: '' };
  const from = senderOf(data);
  if (!from) return { ignore: 'UNKNOWN_SENDER', from: '' };
  const body = text(data.body);
  if (!body) return { ignore: 'NO_TEXT', from };
  const contact = isRecord(data.contact) ? data.contact : {};
  const name = text(contact.pushName) || text(contact.name) || text(contact.shortName);
  return { from, name, text: body.slice(0, 4000) };
}

/** Whether any ACTIVE OpenWA bot is switched on for this number. */
export async function hasBotOn(account: string): Promise<boolean> {
  const found = await AutomationFlowModel.exists({ channel: 'WHATSAPP', status: 'ACTIVE', provider: 'OPENWA', numbers: account });
  return found !== null;
}

async function onReceived(data: unknown, account: string): Promise<void> {
  const parsed = parseOpenWaMessage(data);
  if (!parsed) return;
  if ('ignore' in parsed) {
    // Group and status traffic is not a conversation with the number; logging it would bury the real rows.
    if (parsed.ignore !== 'GROUP_OR_STATUS') {
      await recordBotEvent({ provider: 'OPENWA', account_key: account, contact_key: parsed.from, type: 'IGNORED', reason: parsed.ignore });
    }
    return;
  }
  await inboundWhatsapp({ ...parsed, provider: 'OPENWA', account_key: account });
}

/** A message the number sent: a person's, unless it is a bot's own send coming back. */
export async function checkOwnMessage(data: unknown, account: string, now = Date.now()): Promise<void> {
  if (!isRecord(data) || data.fromMe !== true || !isPersonalChat(data)) return;
  const contact = digits(data.to) || digits(data.chatId);
  if (!contact) return;
  const ref: ChatRef = { provider: 'OPENWA', account_key: account, contact_key: contact };
  const id = text(data.messageId) || text(data.id);
  const stored = id ? await WaLeadMessageModel.findOne({ gateway_message_id: id }).select('sent_by_name').lean() : null;
  if (stored?.sent_by_name?.startsWith(BOT_SENDER_PREFIX)) return;
  if (!stored) {
    const state = await chatState(ref);
    if (state?.bot_at && now - new Date(state.bot_at).getTime() < BOT_ECHO_MS) return;
  }
  await noteHuman(ref, stored?.sent_by_name ? `${stored.sent_by_name} wrote from the CRM` : 'Someone wrote from the phone');
}

/** Handle one stored OpenWA delivery. Never throws: the webhook has already answered. */
export async function routeOpenWaEvent(event: string, data: unknown, account: string | null): Promise<void> {
  if (!account || (event !== 'message.received' && event !== 'message.sent')) return;
  try {
    if (!(await hasBotOn(account))) return;
    if (event === 'message.received') {
      await onReceived(data, account);
      return;
    }
    const timer = setTimeout(() => {
      checkOwnMessage(data, account).catch((error) => logs.server.error('whatsapp-bot', 'ownMessage', { error, account }));
    }, ECHO_CHECK_DELAY_MS);
    timer.unref();
  } catch (error) {
    logs.server.error('whatsapp-bot', 'openwaEvent', { error, event, account });
  }
}
