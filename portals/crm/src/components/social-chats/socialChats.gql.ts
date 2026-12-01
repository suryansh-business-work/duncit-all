import { gql } from '@apollo/client';

/** The social chats of a lead or user: who, where, how they score and why they are theirs. */
export const SOCIAL_CHAT_HISTORY = gql`
  query SocialChatHistory($subject: SocialChatSubject!, $id: ID!) {
    socialChatHistory(subject: $subject, id: $id) {
      conversation_id
      platform
      account_name
      participant {
        external_id
        username
        name
        avatar_url
      }
      last_message_at
      last_message_text
      status
      chat_score
      chat_label
      chat_score_reason
      matched_on
      mapped
    }
  }
`;

/** One of those chats' messages, oldest first. */
export const SOCIAL_CHAT_HISTORY_THREAD = gql`
  query SocialChatHistoryThread($subject: SocialChatSubject!, $id: ID!, $conversation_id: ID!) {
    socialChatHistoryThread(subject: $subject, id: $id, conversation_id: $conversation_id) {
      id
      direction
      text
      attachments {
        type
        url
        name
      }
      location {
        latitude
        longitude
        label
      }
      links {
        id
        url
        short_url
        clicks
        last_clicked_at
      }
      sent_at
      status
      error
      sent_by_name
      automated
      deleted_at
    }
  }
`;
