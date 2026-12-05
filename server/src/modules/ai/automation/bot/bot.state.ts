import { MAX_TAKEOVER_HOURS, type WhatsappProvider } from '../automation.model';
import { BotChatStateModel, type BotChatStateDoc } from './bot.model';
import { recordBotEvent } from './bot.events';

/**
 * Whether the bots should stay quiet in one chat.
 *
 * Two things quiet them. A person — someone in the CRM, or the phone itself —
 * wrote in the chat recently (each bot's own `takeover_hours` says how recent).
 * Or a handover step, or a person in the Agents portal, paused the chat until a
 * time. Either way the contact is talking to a human, and a bot cutting in would
 * talk over them.
 */

const HOUR_MS = 60 * 60_000;

export interface ChatRef {
  provider: WhatsappProvider;
  account_key: string;
  contact_key: string;
}

const where = (ref: ChatRef) => ({ provider: ref.provider, account_key: ref.account_key, contact_key: ref.contact_key });

export async function chatState(ref: ChatRef): Promise<BotChatStateDoc | null> {
  return await BotChatStateModel.findOne(where(ref)).lean<BotChatStateDoc>();
}

/** Quiet for a bot that steps back `takeoverHours` after a person writes; 0 ignores people, never a pause. */
export function isQuiet(state: Pick<BotChatStateDoc, 'human_at' | 'paused_until'> | null, takeoverHours: number, now = new Date()): boolean {
  if (!state) return false;
  if (state.paused_until && state.paused_until > now) return true;
  if (!state.human_at || takeoverHours <= 0) return false;
  return now.getTime() - new Date(state.human_at).getTime() < takeoverHours * HOUR_MS;
}

/** A bot just sent here: its own echo must not read as a person. */
export async function noteBotSent(ref: ChatRef, now = new Date()): Promise<void> {
  await BotChatStateModel.updateOne(where(ref), { $set: { bot_at: now } }, { upsert: true });
}

/** How long after a bot's send an own-number message is still taken for that send's echo. */
export const BOT_ECHO_MS = 30_000;

/** A person wrote in the chat from the number. */
export async function noteHuman(ref: ChatRef, detail: string, now = new Date()): Promise<void> {
  await BotChatStateModel.updateOne(where(ref), { $set: { human_at: now } }, { upsert: true });
  await recordBotEvent({ ...ref, type: 'TAKEOVER', reason: 'PERSON_WROTE', detail });
}

/** Pause every bot in this chat for some hours (a handover step, or a person in the portal). */
export async function pauseChat(ref: ChatRef, hours: number, reason: string, now = new Date()): Promise<Date> {
  const capped = Math.min(Math.max(hours, 1), MAX_TAKEOVER_HOURS);
  const until = new Date(now.getTime() + capped * HOUR_MS);
  await BotChatStateModel.updateOne(where(ref), { $set: { paused_until: until, pause_reason: reason.slice(0, 200) } }, { upsert: true });
  await recordBotEvent({ ...ref, type: 'TAKEOVER', reason: 'PAUSED', detail: `${reason} — until ${until.toISOString()}` });
  return until;
}

/** Hand the chat back to the bots now: the pause and the person's last message no longer count. */
export async function releaseChat(ref: ChatRef, by: string): Promise<boolean> {
  const { matchedCount } = await BotChatStateModel.updateOne(where(ref), { $set: { paused_until: null, human_at: null, pause_reason: '' } });
  if (matchedCount) await recordBotEvent({ ...ref, type: 'RELEASED', detail: `Handed back to the bots by ${by || 'someone'}` });
  return matchedCount > 0;
}
