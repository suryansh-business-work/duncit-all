import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import type { Capability } from './capabilities/registry';
import type { OpenWaErrorCode } from './openwa.envelope';
import type { SplitInput } from './openwa.input';
import type { OpenWaSettings } from './openwa.settings';
import { sendsSince, writesSince } from './openwa.audit';

/**
 * The checks a call passes before it reaches WhatsApp: the chat may be touched at all, a person who
 * asked not to be written to is not written to, and nobody sends faster than the settings allow.
 * Each answers the refusal (code + words) or null.
 */

export interface Refusal {
  code: OpenWaErrorCode;
  message: string;
}

/** Messages, replies, forwards, products and stories: they reach a person and count as sends. */
const SEND_OPS: ReadonlySet<string> = new Set([
  'MessageController_sendText',
  'MessageController_sendImage',
  'MessageController_sendVideo',
  'MessageController_sendAudio',
  'MessageController_sendDocument',
  'MessageController_sendLocation',
  'MessageController_sendContact',
  'MessageController_sendSticker',
  'MessageController_sendPoll',
  'MessageController_reply',
  'MessageController_forward',
  'MessageController_clickButton',
  'CatalogController_sendProduct',
  'StatusController_sendTextStatus',
  'StatusController_sendImageStatus',
  'StatusController_sendVideoStatus',
  'StatusController_sendVoiceStatus',
]);

const KEY = 'default';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const isSend = (capability: Pick<Capability, 'op'>): boolean => SEND_OPS.has(capability.op);

/** Chats in the settings' blocked list are off limits to every OpenWA tool, read or write. */
export function chatRefusal(capability: Capability, input: SplitInput, settings: OpenWaSettings): Refusal | null {
  const blocked = input.chats.find((chat) => settings.blocked_chats.includes(chat.jid));
  if (blocked) return { code: 'CHAT_NOT_ALLOWED', message: `${blocked.jid} is closed to OpenWA tools (Tech › OpenWA › Settings).` };
  if (capability.access === 'READ' || !settings.group_writes_need_allowlist) return null;
  const shared = input.chats.find((chat) => (chat.kind === 'GROUP' || chat.kind === 'CHANNEL') && !settings.allowed_write_chats.includes(chat.jid));
  return shared
    ? { code: 'CHAT_NOT_ALLOWED', message: `${shared.jid} is not on the list of groups and channels OpenWA may change (Tech › OpenWA › Settings).` }
    : null;
}

/** The chat a send goes to. */
function targetOf(input: SplitInput): string | null {
  const to = input.body?.toChatId ?? input.body?.chatId;
  return typeof to === 'string' ? to : null;
}

/**
 * A person who opted out (and has not written since) or is flagged do-not-campaign is not written to.
 * A privacy id (@lid) hides the number the consent is kept under, so it is refused with the way round.
 */
export async function consentRefusal(capability: Capability, input: SplitInput): Promise<Refusal | null> {
  if (!isSend(capability)) return null;
  const target = targetOf(input);
  if (!target) return null;
  const kind = input.chats.find((chat) => chat.jid === target)?.kind;
  if (kind === 'LID') {
    return {
      code: 'CONSENT_REQUIRED',
      message: 'This person hides their number, so their consent cannot be checked. Find the number first (openwa_contact_resolve_phone) and send to it.',
    };
  }
  if (kind !== 'PERSON') return null;
  const phone = target.split('@')[0];
  const lead = await WaUserLeadModel.findOne({ connection_key: KEY, phone }).select('opted_out_at last_received_at do_not_campaign').lean();
  if (lead?.do_not_campaign) return { code: 'CONSENT_REQUIRED', message: 'This person is flagged do-not-contact in the CRM.' };
  const optedOut = lead?.opted_out_at && !(lead.last_received_at && lead.last_received_at > lead.opted_out_at);
  return optedOut ? { code: 'CONSENT_REQUIRED', message: 'This person asked not to get messages. You can write again after they message you.' } : null;
}

/** A person's writes per minute and hour, and an account's sends per day. */
export async function paceRefusal(
  capability: Capability,
  userId: string,
  accountId: string | null,
  settings: OpenWaSettings,
  now = new Date()
): Promise<Refusal | null> {
  if (capability.access === 'READ') return null;
  const [lastMinute, lastHour] = await Promise.all([
    writesSince(userId, new Date(now.getTime() - MINUTE)),
    writesSince(userId, new Date(now.getTime() - HOUR)),
  ]);
  if (lastMinute >= settings.writes_per_minute) {
    return { code: 'RATE_LIMITED', message: `At most ${settings.writes_per_minute} changes a minute; wait a moment.` };
  }
  if (lastHour >= settings.writes_per_hour) return { code: 'RATE_LIMITED', message: `At most ${settings.writes_per_hour} changes an hour; try later.` };
  if (!isSend(capability) || !accountId) return null;
  const today = await sendsSince(accountId, new Date(now.getTime() - 24 * HOUR));
  return today >= settings.sends_per_day_per_account
    ? { code: 'RATE_LIMITED', message: `This account sent ${today} messages through OpenWA in the last 24 hours, the limit set in Tech › OpenWA › Settings.` }
    : null;
}
