import { DM_AUTOMATION_LIMITS as LIMITS } from '@modules/crm/marketing/social/social.automation.settings';
import { REPLY_PROMPT_MAX } from '@modules/crm/marketing/social/social.reply.options';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { REPLY_OPTION_ARGS } from './marketing-alerts.docs';

/** Marketing › Direct Messages: the lead a chat is mapped to, how the person feels, and the AI that answers a chat by itself. */

const CHAT_ID = 'The chat: an id from marketing_social_conversations_table.';

const between = ({ min, max }: { min: number; max: number }, text: string): ArgDoc => ({ text, minimum: min, maximum: max });

const REPLIES = 'Answering real people with nobody pressing Send: show the user what changes and change it only after they say yes.';

export const SOCIAL_CHAT_DOCS: FieldDocs = {
  'QUERY:socialChatLeadOptions': {
    summary:
      'Marketing: the leads a chat can be mapped to, those that already are this person first (matched_on says by handle, phone or email). For SUPER_ADMIN and MARKETING_MANAGER. Never map on a name alone: show the options and let the user pick.',
    args: { conversation_id: CHAT_ID, type: 'One kind of lead. Leave out for every kind.', search: 'A name, city, phone, email or Instagram link. Leave out for the matches and the newest.' },
  },
  'MUTATION:mapSocialConversation': {
    summary:
      "Marketing: map a chat to the lead its person is, and put their profile on that lead. Only the lead the user picked. Nothing on the lead is overwritten; social says what became of the profile. The chat then shows on the lead's Chats tab.",
    args: {
      'input.conversation_id': CHAT_ID,
      'input.type': 'The kind of lead, as marketing_social_chat_lead_options gave it.',
      'input.lead_id': 'The lead_id marketing_social_chat_lead_options gave. Never make one up.',
      'input.update_social': 'false maps the chat and leaves the lead as it is.',
    },
  },
  'MUTATION:markSocialConversationsRead': {
    summary: "Marketing: mark every unread chat of one network as read, as the sidebar's Mark all as read does. Nothing is sent to anybody and the messages stay; only the unread counts go to zero. Returns how many chats were unread. Only when the user asks for it.",
    args: { platform: 'INSTAGRAM, FACEBOOK or X: the network whose chats are marked read.' },
  },
  'MUTATION:unmapSocialConversation': { summary: 'Marketing: take the mapping off a chat. It is not matched by itself again, and the lead keeps the profile.', args: { id: CHAT_ID } },
  'MUTATION:refreshSocialParticipant': { summary: "Marketing: read the person's photo and name from their network again.", args: { id: CHAT_ID } },
  'MUTATION:analyseSocialConversation': {
    summary: "Marketing: ask the AI how the person in a chat feels (0 very unhappy, 50 neutral, 100 very happy). It is the AI's read, not a fact about the person.",
    args: { id: CHAT_ID },
  },
  'MUTATION:setSocialAutoReply': {
    summary: `Marketing: let the AI answer one chat by itself, or stop it. On is for SUPER_ADMIN and MARKETING_MANAGER; it also takes the chat off pause, so read pause_reason first and tell the user why it stopped. ${REPLIES}`,
    args: { id: CHAT_ID, enabled: 'true lets the AI answer this chat; false stops it at once.', ...REPLY_OPTION_ARGS },
  },
  'QUERY:socialDmAutomation': { summary: 'Marketing: Direct Messages › Automation: when, how often and how the AI answers chats by itself, and what is done to chats without anyone pressing a button.' },
  'MUTATION:updateSocialDmAutomation': {
    summary: `Marketing: change Direct Messages › Automation. It replaces every setting, so read marketing_social_dm_automation first and send back what the user did not change. ${REPLIES}`,
    args: {
      'input.ai_reply_enabled': 'The master switch. false stops the AI in every chat.',
      'input.ai_reply_all_chats': 'true answers every chat nobody switched off.',
      'input.ai_reply_new_chats': 'true switches it on for each chat that starts from now on.',
      'input.ai_reply_approval': 'true leaves each answer in Approvals for a person.',
      'input.ai_reply_delay_seconds': between(LIMITS.delay, "Seconds to wait after the person's last message."),
      'input.ai_reply_schedule': 'ALWAYS, BETWEEN the two times, or OUTSIDE them.',
      'input.ai_reply_from': "HH:mm in the admin's time zone.",
      'input.ai_reply_to': "HH:mm in the admin's time zone; not the same as ai_reply_from.",
      'input.ai_reply_chat_cap': between(LIMITS.chatCap, 'The most answers one chat gets in 24 hours.'),
      'input.ai_reply_account_cap': between(LIMITS.accountCap, 'The most answers one account sends in 24 hours.'),
      'input.ai_reply_tone': 'How it sounds.',
      'input.ai_reply_basis': 'HISTORY answers from the chat; PROMPT also follows ai_reply_prompt.',
      'input.ai_reply_prompt': { text: 'What the team asks for, when ai_reply_basis is PROMPT; else empty.', maxLength: REPLY_PROMPT_MAX },
      'input.ai_reply_language': 'The language it writes in; AUTO is the one the person writes in.',
      'input.ai_reply_knowledge': { text: 'Facts it may tell anyone who writes. Public facts only: never anything personal or internal.', maxLength: LIMITS.knowledge },
      'input.ai_reply_disclosure': { text: 'The first line of its first answer in a chat, saying it is an AI. Empty says nothing.', maxLength: LIMITS.disclosure },
      'input.ai_reply_handoff_keywords': 'Words that send a chat to a person. Not a stop or start word of Social settings.',
      'input.ai_reply_handoff_message': { text: 'What the person is told then. Empty sends nothing.', maxLength: LIMITS.handoffMessage },
      'input.follow_up_enabled': 'true sends one follow-up, at most, when somebody goes quiet.',
      'input.follow_up_hours': between(LIMITS.followUpHours, 'Hours of quiet before it.'),
      'input.auto_sentiment': 'true reads how the person feels after each new message.',
      'input.auto_map_leads': 'true maps a chat whose handle, phone or email is on exactly one lead.',
      'input.auto_lead_from_hot': 'true puts chats the AI calls hot in the lead pipeline.',
      'input.auto_close_days': between(LIMITS.closeDays, 'Days of quiet after which an answered chat is marked done; 0 never.'),
    },
  },
};
