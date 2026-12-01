import { answeredChats } from './social.aiReply.scope';
import { loadDmAutomation } from './social.automation.settings';
import { SocialConversationModel } from './social.conversation.model';

/**
 * A person wrote, so the AI owes the chat an answer once they have stopped for
 * a moment (social.aiReply.ts gives it). Nothing happens in a chat that is not
 * switched on, is paused, opted out or marked spam, nor for a message read back
 * from before Meta's window: connecting an account never answers its history.
 */
export const AI_NAME = 'Duncit AI';

const HOUR_MS = 3_600_000;
/** A chat's first message switches the AI on only when it has just come. */
const NEW_CHAT_MS = HOUR_MS;
/** Older than this it could not be answered in time. */
const ANSWERABLE_MS = 23 * HOUR_MS;

export interface InboundMessage {
  conversation_id: string;
  external_id: string;
  sent_at: Date;
  /** The message made the conversation. */
  first_message: boolean;
}

export async function queueAiReply(dm: InboundMessage, now = Date.now()): Promise<void> {
  const age = now - dm.sent_at.getTime();
  if (age > ANSWERABLE_MS) return;
  const settings = await loadDmAutomation();
  if (!settings.ai_reply_enabled) return;
  if (dm.first_message && settings.ai_reply_new_chats && age <= NEW_CHAT_MS) {
    await SocialConversationModel.updateOne(
      { _id: dm.conversation_id },
      { $set: { 'ai_reply.enabled': true, 'ai_reply.by_name': AI_NAME, 'ai_reply.at': new Date(now) } }
    );
  }
  await SocialConversationModel.updateOne(
    { _id: dm.conversation_id, ...answeredChats(settings), 'ai_reply.paused_at': null, opted_out: { $ne: true }, status: { $ne: 'SPAM' } },
    {
      $set: {
        'ai_reply.due_at': new Date(now + settings.ai_reply_delay_seconds * 1000),
        'ai_reply.trigger_id': dm.external_id,
        'ai_reply.attempts': 0,
      },
    }
  );
}
