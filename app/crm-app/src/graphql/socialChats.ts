import { gql } from '@/generated/graphql';

/**
 * The Chats tab of a lead and of a WhatsApp lead: the social direct messages
 * matched to the person, the same two operations the CRM portal's tab runs.
 */
export const CrmAppSocialChatsDocument = gql(`
  query CrmAppSocialChats($subject: SocialChatSubject!, $id: ID!) {
    socialChatHistory(subject: $subject, id: $id) {
      conversation_id platform account_name
      participant { external_id username name avatar_url }
      last_message_at last_message_text
      chat_score chat_label chat_score_reason matched_on mapped
    }
  }
`);

export const CrmAppSocialChatThreadDocument = gql(`
  query CrmAppSocialChatThread($subject: SocialChatSubject!, $id: ID!, $conversation_id: ID!) {
    socialChatHistoryThread(subject: $subject, id: $id, conversation_id: $conversation_id) {
      id direction text
      attachments { type url name }
      location { latitude longitude label }
      links { id url clicks }
      sent_at status error sent_by_name automated deleted_at
    }
  }
`);
