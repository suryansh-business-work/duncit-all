import { gql } from '@apollo/client';
import type { SocialAccountStatus, SocialPlatform } from '../social-accounts-page/queries';
import type { SocialChatLeadType, SocialConversation } from '../inbox-page/dm.queries';
import type { ShortLinkClickRow, ShortLinkStats } from '../short-links-page/queries';

export type SocialChatAttachmentKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE';
export type SocialChatPeriod = 'TODAY' | 'YESTERDAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'CUSTOM' | 'ALL';
export type SocialChatExportFormat = 'CSV' | 'JSON' | 'TXT';

export type SocialChatLeadMatch = 'HANDLE' | 'PHONE' | 'EMAIL' | 'MARKETING_LEAD';

/** A lead offered for a chat. `matched_on` says how it already is this person; empty for one found by searching. */
export interface SocialChatLeadOption {
  type: SocialChatLeadType;
  lead_id: string;
  name: string;
  detail: string;
  matched_on: SocialChatLeadMatch[];
}

export interface MapSocialConversationInput {
  conversation_id: string;
  type: SocialChatLeadType;
  lead_id: string;
  update_social: boolean;
}

/** The CRM record a pipeline lead becomes. */
export type MarketingLeadCrmKind = 'VENUE' | 'HOST' | 'ECOMM';

export interface SocialChatAttachmentRule {
  kind: SocialChatAttachmentKind;
  /** File extensions, without the dot. */
  extensions: string[];
  max_bytes: number;
}

export interface SocialChatAccount {
  id: string;
  name: string;
  handle: string;
  avatar_url: string;
  status: SocialAccountStatus;
  missing_permission: string | null;
  ready: boolean;
}

export interface SocialChatChannel {
  platform: SocialPlatform;
  supported: boolean;
  enabled: boolean;
  accounts: SocialChatAccount[];
  unread: number;
  open: number;
  max_length: number;
  attachments: SocialChatAttachmentRule[];
  can_delete: boolean;
  can_edit: boolean;
  windowed: boolean;
}

/** What the sidebar needs of a network: whether its chat opens, and how many chats wait unread. */
export type SocialChatNavChannel = Pick<SocialChatChannel, 'platform' | 'enabled' | 'unread'>;

export interface SocialConversationPage {
  rows: SocialConversation[];
  total: number;
  page: number;
  page_size: number;
}

export interface SocialChatLinkInsight {
  link: { id: string; url: string; short_url: string; clicks: number; last_clicked_at: string | null };
  stats: Pick<ShortLinkStats, 'total_clicks' | 'unique_visitors' | 'countries' | 'devices' | 'platforms'>;
}

/** One click on a chat’s link, with who made it when that can be told. */
export interface SocialChatLinkClick extends ShortLinkClickRow {
  visitor_name: string | null;
  visitor_no: number | null;
  visitor_clicks: number | null;
}

export interface SocialChatSummary {
  id: string;
  platform: SocialPlatform | null;
  conversation_id: string | null;
  period: SocialChatPeriod;
  from: string;
  to: string;
  conversations: number;
  messages: number;
  overview: string;
  highlights: string[];
  questions: string[];
  complaints: string[];
  hot_chats: { conversation_id: string; person: string; why: string }[];
  follow_ups: string[];
  tomorrow_plan: string[];
  created_by_name: string;
  created_at: string;
}

/** The chats a review or an export covers; nothing set means every chat. */
export interface SocialChatScopeInput {
  platform?: SocialPlatform;
  conversation_id?: string;
}

export interface SocialChatPeriodInput {
  period: SocialChatPeriod;
  /** CUSTOM only: the first and last day, yyyy-MM-dd. */
  from?: string;
  to?: string;
}

export interface SocialChatExport {
  filename: string;
  mime_type: string;
  content: string;
  conversations: number;
  messages: number;
  truncated: boolean;
}

export interface SocialChatLocationInput {
  latitude: number;
  longitude: number;
  label: string;
}

export interface SocialChatAttachmentInput {
  kind: SocialChatAttachmentKind;
  url: string;
  name: string;
}

export interface SendSocialChatMessageInput {
  conversation_id: string;
  text?: string;
  attachment?: SocialChatAttachmentInput;
  location?: SocialChatLocationInput;
  /** The sender saying that the brackets in the text are meant. */
  allow_placeholders?: boolean;
}

export const SOCIAL_CHAT_NAV = gql`
  query SocialChatNav {
    socialChatChannels {
      platform
      enabled
      unread
    }
  }
`;

/** The sidebar's Mark all as read: every unread chat of one network; how many were unread comes back. */
export const MARK_SOCIAL_CONVERSATIONS_READ = gql`
  mutation MarkSocialConversationsRead($platform: SocialPlatform!) {
    markSocialConversationsRead(platform: $platform)
  }
`;

export const SOCIAL_CHAT_CHANNELS = gql`
  query SocialChatChannels {
    socialChatChannels {
      platform
      supported
      enabled
      accounts {
        id
        name
        handle
        avatar_url
        status
        missing_permission
        ready
      }
      unread
      open
      max_length
      attachments {
        kind
        extensions
        max_bytes
      }
      can_delete
      can_edit
      windowed
    }
  }
`;

export const SOCIAL_CHAT_LINK_CLICKS = gql`
  query SocialChatLinkClicks($message_id: ID!, $link_id: ID!, $query: TableQueryInput) {
    socialChatLinkClicks(message_id: $message_id, link_id: $link_id, query: $query) {
      total
      rows {
        id
        click_id
        clicked_at
        visitor_name
        visitor_no
        visitor_clicks
        platform
        referrer_host
        device_type
        os
        browser
        country
        region
        city
        consent_signal
      }
    }
  }
`;

export const SOCIAL_CHAT_LINK_INSIGHTS = gql`
  query SocialChatLinkInsights($message_id: ID!) {
    socialChatLinkInsights(message_id: $message_id) {
      link {
        id
        url
        short_url
        clicks
        last_clicked_at
      }
      stats {
        total_clicks
        unique_visitors
        countries {
          label
          count
        }
        devices {
          label
          count
        }
        platforms {
          label
          count
        }
      }
    }
  }
`;

export const SOCIAL_CHAT_LEAD_OPTIONS = gql`
  query SocialChatLeadOptions($conversation_id: ID!, $type: SocialChatLeadType, $search: String) {
    socialChatLeadOptions(conversation_id: $conversation_id, type: $type, search: $search) {
      type
      lead_id
      name
      detail
      matched_on
    }
  }
`;

/** Hand a pipeline lead to the CRM. Once only. */
export const PROMOTE_MARKETING_LEAD = gql`
  mutation PromoteMarketingLead($id: ID!, $kind: MarketingLeadCrmKind!) {
    promoteMarketingLeadToCrm(id: $id, kind: $kind) {
      id
    }
  }
`;

const SUMMARY_FIELDS = gql`
  fragment SocialChatSummaryFields on SocialChatSummary {
    id
    platform
    conversation_id
    period
    from
    to
    conversations
    messages
    overview
    highlights
    questions
    complaints
    hot_chats {
      conversation_id
      person
      why
    }
    follow_ups
    tomorrow_plan
    created_by_name
    created_at
  }
`;

export const SOCIAL_CHAT_SUMMARIES = gql`
  query SocialChatSummaries($platform: SocialPlatform, $conversation_id: ID, $limit: Int) {
    socialChatSummaries(platform: $platform, conversation_id: $conversation_id, limit: $limit) {
      ...SocialChatSummaryFields
    }
  }
  ${SUMMARY_FIELDS}
`;

export const CREATE_SOCIAL_CHAT_SUMMARY = gql`
  mutation CreateSocialChatSummary($input: SocialChatSummaryInput!) {
    createSocialChatSummary(input: $input) {
      ...SocialChatSummaryFields
    }
  }
  ${SUMMARY_FIELDS}
`;

export const EXPORT_SOCIAL_CHATS = gql`
  mutation ExportSocialChats($input: SocialChatExportInput!) {
    exportSocialChats(input: $input) {
      filename
      mime_type
      content
      conversations
      messages
      truncated
    }
  }
`;
