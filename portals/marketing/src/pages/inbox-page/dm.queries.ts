import { gql } from '@apollo/client';
import type { SocialPlatform, SocialSentiment, SocialSeverity } from '../social-accounts-page/queries';
import type { SocialInboxStatus } from './queries';

/** The Comments page's channel tabs, as the `?channel=` URL names them. */
export type InboxChannel = 'all' | 'comments' | 'threads';
export type SocialWindowState = 'OPEN' | 'HUMAN_AGENT' | 'CLOSED';
/** What the AI read a chat as; its 0-100 score sits beside it. */
export type SocialChatLabel = 'HOT_LEAD' | 'INTERESTED' | 'SUPPORT' | 'COMPLAINT' | 'GENERAL' | 'SPAM';
export type SocialInboxItemKind = 'COMMENT' | 'THREADS_REPLY' | 'DM';

export interface SocialConversation {
  id: string;
  account_id: string;
  account_name: string;
  platform: SocialPlatform;
  /** `external_id` is the person's Instagram- or Page-scoped ID, the one New message takes. */
  participant: { external_id: string; username: string; name: string; avatar_url: string };
  last_message_at: string | null;
  last_inbound_at: string | null;
  last_message_text: string;
  unread_count: number;
  status: SocialInboxStatus;
  assigned_user_id: string | null;
  assigned_name: string | null;
  ai_sentiment: SocialSentiment | null;
  ai_severity: SocialSeverity | null;
  chat_score: number | null;
  chat_label: SocialChatLabel | null;
  chat_score_reason: string;
  chat_scored_at: string | null;
  opted_out: boolean;
  ig_lead_id: string | null;
  marketing_lead_id: string | null;
  window_state: SocialWindowState;
  window_closes_at: string | null;
}

/** A tracked duncit.com link in a message we sent, and how often it was opened. */
export interface SocialChatLink {
  id: string;
  url: string;
  short_url: string;
  clicks: number;
  last_clicked_at: string | null;
}

export interface SocialMessage {
  id: string;
  direction: 'IN' | 'OUT';
  text: string;
  attachments: { type: string; url: string; name: string }[];
  sent_at: string | null;
  status: 'RECEIVED' | 'SENT' | 'FAILED';
  error: string;
  sent_by_name: string;
  automated: boolean;
  tag: string;
  location: { latitude: number; longitude: number; label: string } | null;
  links: SocialChatLink[];
  /** When our copy was deleted on the network; the words are gone from here too. */
  deleted_at: string | null;
  can_delete: boolean;
}

export interface SocialConversationThread {
  conversation: SocialConversation;
  messages: SocialMessage[];
  missing_permission: string | null;
  max_length: number;
}

export interface SocialInboxItem {
  id: string;
  kind: SocialInboxItemKind;
  platform: SocialPlatform;
  account_id: string;
  account_name: string;
  author: string;
  text: string;
  status: SocialInboxStatus;
  ai_sentiment: SocialSentiment | null;
  ai_severity: SocialSeverity | null;
  assigned_name: string | null;
  at: string | null;
  unread_count: number;
}

const CONVERSATION_FIELDS = gql`
  fragment ConversationFields on SocialConversation {
    id
    account_id
    account_name
    platform
    participant {
      external_id
      username
      name
      avatar_url
    }
    last_message_at
    last_inbound_at
    last_message_text
    unread_count
    status
    assigned_user_id
    assigned_name
    ai_sentiment
    ai_severity
    chat_score
    chat_label
    chat_score_reason
    chat_scored_at
    opted_out
    ig_lead_id
    marketing_lead_id
    window_state
    window_closes_at
  }
`;

const THREAD_FIELDS = gql`
  fragment ConversationThreadFields on SocialConversationThread {
    conversation {
      ...ConversationFields
    }
    messages {
      id
      direction
      text
      attachments {
        type
        url
        name
      }
      sent_at
      status
      error
      sent_by_name
      automated
      tag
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
      deleted_at
      can_delete
    }
    missing_permission
    max_length
  }
  ${CONVERSATION_FIELDS}
`;

export const SOCIAL_CONVERSATIONS_TABLE = gql`
  query SocialConversationsTable($query: TableQueryInput, $view: SocialInboxView) {
    socialConversationsTable(query: $query, view: $view) {
      rows {
        ...ConversationFields
      }
      total
      page
      page_size
    }
  }
  ${CONVERSATION_FIELDS}
`;

export const SOCIAL_INBOX_ITEMS_TABLE = gql`
  query SocialInboxItemsTable($query: TableQueryInput, $view: SocialInboxView) {
    socialInboxItemsTable(query: $query, view: $view) {
      rows {
        id
        kind
        platform
        account_id
        account_name
        author
        text
        status
        ai_sentiment
        ai_severity
        assigned_name
        at
        unread_count
      }
      total
      page
      page_size
    }
  }
`;

export const SOCIAL_DM_SUMMARY = gql`
  query SocialDmSummary {
    socialDmSummary {
      open
      flagged
      unassigned
      mine
    }
  }
`;

export const SOCIAL_CONVERSATION = gql`
  query SocialConversation($id: ID!) {
    socialConversation(id: $id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

export const MARK_SOCIAL_CONVERSATION_READ = gql`
  mutation MarkSocialConversationRead($id: ID!) {
    markSocialConversationRead(id: $id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

/** Words, a file, a place, or any of them together, into a chat. */
export const SEND_SOCIAL_CHAT_MESSAGE = gql`
  mutation SendSocialChatMessage($input: SendSocialChatMessageInput!) {
    sendSocialChatMessage(input: $input) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

/** Only on a network whose API lets a sent message be deleted (X). */
export const DELETE_SOCIAL_MESSAGE = gql`
  mutation DeleteSocialMessage($id: ID!) {
    deleteSocialMessage(id: $id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

export const SCORE_SOCIAL_CONVERSATION = gql`
  mutation ScoreSocialConversation($id: ID!) {
    scoreSocialConversation(id: $id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

/** A message to a person by ID or @username — only one who wrote to the account first, inside Meta's window. */
export const SEND_NEW_SOCIAL_MESSAGE = gql`
  mutation SendNewSocialMessage($input: SendNewSocialMessageInput!) {
    sendNewSocialMessage(input: $input) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

export const SUGGEST_SOCIAL_MESSAGE = gql`
  mutation SuggestSocialMessage($id: ID!) {
    suggestSocialMessage(id: $id) {
      text
      run_id
    }
  }
`;

export const ASSIGN_SOCIAL_CONVERSATION = gql`
  mutation AssignSocialConversation($id: ID!, $user_id: ID) {
    assignSocialConversation(id: $id, user_id: $user_id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

export const SET_SOCIAL_CONVERSATION_STATUS = gql`
  mutation SetSocialConversationStatus($id: ID!, $status: SocialInboxStatus!) {
    setSocialConversationStatus(id: $id, status: $status) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

export const CREATE_LEAD_FROM_SOCIAL_CONVERSATION = gql`
  mutation CreateLeadFromSocialConversation($id: ID!) {
    createLeadFromSocialConversation(id: $id) {
      lead_id
      merged
      thread {
        ...ConversationThreadFields
      }
    }
  }
  ${THREAD_FIELDS}
`;
