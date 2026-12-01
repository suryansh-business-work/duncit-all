import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { upsertLead } from '../leads/marketingLead.service';
import { AI_NAME } from './social.aiReply.queue';
import { loadDmAutomation } from './social.automation.settings';
import { autoMapChat } from './social.chat.leads';
import { SocialConversationModel, type SocialConversationDoc } from './social.conversation.model';

/**
 * What is done to chats without anyone pressing a button, each switched in
 * Direct Messages › Automation: a chat that is plainly a lead's is mapped to
 * that lead, a hot one is put in the lead pipeline, and an answered one that
 * went quiet is marked done.
 */
const COMPONENT = 'social-chat-care';
const PER_PASS = 20;
const DAY_MS = 86_400_000;

/** The chats nobody mapped where something that could match is new: never looked up, a new message, or a new profile. */
export async function mapPendingChats(): Promise<number> {
  if (!(await loadDmAutomation()).auto_map_leads) return 0;
  const waiting = await SocialConversationModel.find({
    lead_map: null,
    lead_map_off: { $ne: true },
    $or: [
      { lead_checked_at: null },
      { $expr: { $gt: ['$last_inbound_at', '$lead_checked_at'] } },
      { $expr: { $gt: ['$participant.profile_checked_at', '$lead_checked_at'] } },
    ],
  })
    .sort({ last_message_at: -1 })
    .limit(PER_PASS)
    .select('_id')
    .lean();
  const mapped = await inSequence(waiting, async ({ _id }) => {
    await SocialConversationModel.updateOne({ _id }, { $set: { lead_checked_at: new Date() } });
    return autoMapChat(String(_id));
  });
  return mapped.filter(Boolean).length;
}

async function addLead(chat: SocialConversationDoc): Promise<void> {
  const instagram = chat.platform === 'INSTAGRAM';
  const { lead, merged } = await upsertLead(
    {
      name: chat.participant.name || chat.participant.username,
      source: instagram ? 'INSTAGRAM' : 'MANUAL',
      instagram_handle: instagram ? chat.participant.username : '',
      stage: 'REPLIED',
    },
    { id: null, name: AI_NAME }
  );
  await SocialConversationModel.updateOne({ _id: chat._id }, { $set: { marketing_lead_id: lead.id } });
  logs.server.info(COMPONENT, 'lead', { conversation_id: String(chat._id), lead_id: lead.id, merged });
}

/** The chats the AI called hot that are in no pipeline yet. One with no name waits for its profile. */
export async function addHotLeads(): Promise<number> {
  if (!(await loadDmAutomation()).auto_lead_from_hot) return 0;
  const hot = await SocialConversationModel.find({
    chat_label: 'HOT_LEAD',
    marketing_lead_id: null,
    status: { $ne: 'SPAM' },
    $or: [{ 'participant.name': { $ne: '' } }, { 'participant.username': { $ne: '' } }],
  })
    .sort({ last_message_at: -1 })
    .limit(PER_PASS)
    .lean<SocialConversationDoc[]>();
  await inSequence(hot, addLead);
  return hot.length;
}

/** Answered chats with nothing new for as long as the team says are marked done. */
export async function closeIdleChats(now = new Date()): Promise<number> {
  const { auto_close_days: days } = await loadDmAutomation();
  if (days === 0) return 0;
  const closed = await SocialConversationModel.updateMany(
    { status: 'REPLIED', last_message_at: { $lt: new Date(now.getTime() - days * DAY_MS) } },
    { $set: { status: 'DONE' } }
  );
  return closed.modifiedCount;
}
