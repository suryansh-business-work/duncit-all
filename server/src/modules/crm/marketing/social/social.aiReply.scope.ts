import type { DmAutomation } from './social.automation.settings';

/**
 * Which chats the AI answers: each one a marketer switched on and, while the
 * team answers every chat by AI, each one nobody has switched at all. A chat a
 * person switched off stays off either way, and turning the team's switch off
 * leaves every chat as its own people left it.
 */
type Scope = Pick<DmAutomation, 'ai_reply_all_chats'>;

/** Nobody switched it: `at` is when somebody (or a new chat's own start) last did. */
interface Switch {
  enabled?: boolean | null;
  at?: Date | null;
}

export const answersChat = (chat: Switch | null | undefined, settings: Scope): boolean => Boolean(chat?.enabled) || (settings.ai_reply_all_chats && !chat?.at);

/** The same, as a filter on chats. */
export const answeredChats = (settings: Scope): Record<string, unknown> =>
  settings.ai_reply_all_chats ? { $or: [{ 'ai_reply.enabled': true }, { 'ai_reply.at': null }] } : { 'ai_reply.enabled': true };
