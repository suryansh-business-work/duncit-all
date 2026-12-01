import { gql } from '@apollo/client';
import type { MarketingLeadPipeline, MarketingLeadSource, MarketingLeadStage } from '../leads-shared/types';
import type { SocialPlatform, SocialSentiment, SocialSeverity } from '../social-accounts-page/queries';
import type { SocialReplyLanguage, SocialReplyOptions } from '../direct-messages/reply-options-form/reply-options.types';
import type { SocialCommentOutcome } from './comments.queries';
import type { SocialInboxStatus } from './queries';

/** The Comments page's channel tabs, as the `?channel=` URL names them. */
export type InboxChannel = 'all' | 'comments' | 'threads';
export type SocialWindowState = 'OPEN' | 'HUMAN_AGENT' | 'CLOSED';
/** What the AI read a chat as; its 0-100 score sits beside it. */
export type SocialChatLabel = 'HOT_LEAD' | 'INTERESTED' | 'SUPPORT' | 'COMPLAINT' | 'GENERAL' | 'SPAM';
export type SocialInboxItemKind = 'COMMENT' | 'THREADS_REPLY' | 'DM';

export type SocialChatLeadType = 'VENUE_LEAD' | 'HOST_LEAD' | 'ECOMM_LEAD' | 'CREATOR_LEAD' | 'COMMUNITY_LEAD' | 'WA_LEAD';
export type SocialChatMood = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'MIXED';
export type SocialChatTrend = 'UP' | 'STEADY' | 'DOWN';
export type SocialChatEmotion = 'HAPPY' | 'EXCITED' | 'CURIOUS' | 'GRATEFUL' | 'CALM' | 'CONFUSED' | 'WORRIED' | 'DISAPPOINTED' | 'FRUSTRATED' | 'ANGRY';
/** Why the AI stopped answering a chat until a person looks. */
export type SocialAiPause = 'HUMAN_ASKED' | 'INJECTION' | 'SENSITIVE' | 'UNSURE' | 'UNSAFE_REPLY' | 'LIMIT' | 'FAILED';
/** What became of the person's profile on the lead a chat was mapped to. */
export type SocialChatProfileOutcome = 'ADDED' | 'ALREADY_THERE' | 'NO_PROFILE' | 'NOT_KEPT' | 'FULL';

/** The lead a chat's person is. Without a CRM seat only the kind is shown. */
export interface SocialChatMappedLead {
  type: SocialChatLeadType;
  lead_id: string | null;
  name: string;
  image_url: string;
  url: string | null;
  auto: boolean;
  by_name: string;
  at: string | null;
}

/** Where the person is in the Marketing lead pipeline, and the CRM record they became. */
export interface SocialChatPipelineLead {
  id: string;
  name: string;
  pipeline: MarketingLeadPipeline;
  stage: MarketingLeadStage;
  source: MarketingLeadSource;
  created_at: string | null;
  crm_type: SocialChatLeadType | null;
  crm_id: string | null;
  crm_url: string | null;
}

/** Whether the AI answers a chat by itself. */
export interface SocialChatAiReply {
  enabled: boolean;
  /** What a marketer chose for this chat; null goes by Direct Messages › Automation. */
  options: SocialReplyOptions | null;
  by_name: string;
  at: string | null;
  paused: boolean;
  paused_at: string | null;
  pause_reason: SocialAiPause | null;
  waiting: boolean;
}

/** How the person feels: 0 very unhappy, 50 neutral, 100 very happy. */
export interface SocialChatSentiment {
  score: number;
  mood: SocialChatMood;
  trend: SocialChatTrend;
  urgency: SocialSeverity;
  emotions: SocialChatEmotion[];
  reason: string;
  advice: string[];
  read_at: string | null;
  history: { score: number; at: string | null }[];
}

export interface SocialConversation {
  id: string;
  account_id: string;
  account_name: string;
  platform: SocialPlatform;
  /** `external_id` is the person's Instagram- or Page-scoped ID, the one New message takes. */
  participant: { external_id: string; username: string; name: string; avatar_url: string; profile_url: string };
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
  mapped_lead: SocialChatMappedLead | null;
  pipeline_lead: SocialChatPipelineLead | null;
  ai_reply: SocialChatAiReply;
  sentiment: SocialChatSentiment | null;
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
  /** The language the person writes in; null when their messages do not say. */
  detected_language: SocialReplyLanguage | null;
  /** Answers the AI gave here in the last 24 hours. */
  ai_replies_today: number;
}

export interface SocialInboxItem extends SocialCommentOutcome {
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
  ai_reason: string;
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
      profile_url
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
    mapped_lead {
      type
      lead_id
      name
      image_url
      url
      auto
      by_name
      at
    }
    pipeline_lead {
      id
      name
      pipeline
      stage
      source
      created_at
      crm_type
      crm_id
      crm_url
    }
    ai_reply {
      enabled
      options {
        basis
        prompt
        language
      }
      by_name
      at
      paused
      paused_at
      pause_reason
      waiting
    }
    sentiment {
      score
      mood
      trend
      urgency
      emotions
      reason
      advice
      read_at
      history {
        score
        at
      }
    }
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
    detected_language
    ai_replies_today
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
        ai_reason
        assigned_name
        at
        unread_count
        removed_at
        removed_how
        automation {
          action
          state
          reason
          text
          error
          due_at
          at
          run_id
        }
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

/** Ask the AI how the person feels, now. */
export const ANALYSE_SOCIAL_CONVERSATION = gql`
  mutation AnalyseSocialConversation($id: ID!) {
    analyseSocialConversation(id: $id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

/** Read the person's photo and name from the network again. */
export const REFRESH_SOCIAL_PARTICIPANT = gql`
  mutation RefreshSocialParticipant($id: ID!) {
    refreshSocialParticipant(id: $id) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

/** Let the AI answer this chat by itself, or stop it. */
export const SET_SOCIAL_AUTO_REPLY = gql`
  mutation SetSocialAutoReply($id: ID!, $enabled: Boolean!, $options: SocialReplyOptionsInput) {
    setSocialAutoReply(id: $id, enabled: $enabled, options: $options) {
      ...ConversationThreadFields
    }
  }
  ${THREAD_FIELDS}
`;

/** The lead this person is; their profile goes on it too when asked. */
export const MAP_SOCIAL_CONVERSATION = gql`
  mutation MapSocialConversation($input: MapSocialConversationInput!) {
    mapSocialConversation(input: $input) {
      social
      thread {
        ...ConversationThreadFields
      }
    }
  }
  ${THREAD_FIELDS}
`;

export const UNMAP_SOCIAL_CONVERSATION = gql`
  mutation UnmapSocialConversation($id: ID!) {
    unmapSocialConversation(id: $id) {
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
  mutation SuggestSocialMessage($id: ID!, $options: SocialReplyOptionsInput) {
    suggestSocialMessage(id: $id, options: $options) {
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
