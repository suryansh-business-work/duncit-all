import { gql } from '@apollo/client';
import type { SocialAccountStatus, SocialCommentRow, SocialPlatform } from '../social-accounts-page/queries';
import type { SocialCommentOutcome, SocialCommentRemoval } from './comments.queries';

export type SocialInboxStatus = 'OPEN' | 'REPLIED' | 'DONE' | 'SPAM';
export type SocialInboxView = 'OPEN' | 'FLAGGED' | 'UNASSIGNED' | 'MINE' | 'ALL';

export interface SocialCommentReply {
  at: string | null;
  by_user_id: string;
  by_name: string;
  text: string;
  external_id: string;
  ok: boolean;
  error: string;
}

/** A comment as the Inbox shows it: the Monitoring row plus who is on it and what was said back. */
export interface InboxComment extends SocialCommentRow, SocialCommentOutcome {
  status: SocialInboxStatus;
  removed_by_name: string;
  assigned_user_id: string | null;
  assigned_name: string | null;
  replies: SocialCommentReply[];
  last_activity_at: string | null;
}

export interface SocialInboxSummary {
  open: number;
  flagged: number;
  unassigned: number;
  mine: number;
}

export interface SocialReplyCapability {
  platform: SocialPlatform;
  can_reply: boolean;
  missing_permission: string | null;
  max_length: number;
}

export interface InboxAccount {
  id: string;
  name: string;
  platform: SocialPlatform;
  /** An EXPIRED account sends nothing until it is reconnected. */
  status: SocialAccountStatus;
  /** The messaging permission an Instagram or Facebook account lacks; null when it has it (or the network has no DMs here). */
  messaging_missing_permission: string | null;
}

/** An account as the Comments page knows it: what it may do with a comment, too. */
export interface CommentAccount extends InboxAccount {
  /** The permission this account lacks to answer a comment, and to take one down; null when it has it. */
  comment_reply_missing_permission: string | null;
  comment_removal_missing_permission: string | null;
  /** What taking a comment down does on its network. */
  comment_removal: SocialCommentRemoval;
}

const INBOX_FIELDS = gql`
  fragment InboxCommentFields on SocialComment {
    id
    account_id
    account_name
    platform
    post_text
    post_permalink
    permalink
    author_name
    author_handle
    text
    published_at
    likes
    ai_status
    ai_sentiment
    ai_categories
    ai_severity
    ai_reason
    review_status
    status
    assigned_user_id
    assigned_name
    replies {
      at
      by_user_id
      by_name
      text
      external_id
      ok
      error
    }
    last_activity_at
    removed_at
    removed_how
    removed_by_name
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
`;

export const SOCIAL_INBOX_TABLE = gql`
  query SocialInboxTable($query: TableQueryInput, $view: SocialInboxView, $channel: SocialInboxChannel) {
    socialInboxTable(query: $query, view: $view, channel: $channel) {
      rows {
        ...InboxCommentFields
      }
      total
      page
      page_size
    }
  }
  ${INBOX_FIELDS}
`;

/** One comment, for opening a comment row of the All tab. */
export const SOCIAL_INBOX_COMMENT = gql`
  query SocialInboxComment($id: ID!) {
    socialInboxComment(id: $id) {
      ...InboxCommentFields
    }
  }
  ${INBOX_FIELDS}
`;

export const SOCIAL_INBOX_SUMMARY = gql`
  query SocialInboxSummary {
    socialInboxSummary {
      open
      flagged
      unassigned
      mine
    }
  }
`;

/** The accounts for the account filter and what each may do with a comment, what each network takes, and whether the automation is on — one request. */
export const SOCIAL_INBOX_SETUP = gql`
  query SocialInboxSetup {
    socialAccounts {
      id
      name
      platform
      status
      messaging_missing_permission
      comment_reply_missing_permission
      comment_removal_missing_permission
      comment_removal
    }
    socialReplyCapabilities {
      platform
      can_reply
      missing_permission
      max_length
    }
    socialCommentSettings {
      enabled
    }
  }
`;

export interface InboxSetup {
  socialAccounts: CommentAccount[];
  socialReplyCapabilities: SocialReplyCapability[];
  socialCommentSettings: { enabled: boolean };
}

export const ASSIGN_SOCIAL_COMMENT = gql`
  mutation AssignSocialComment($id: ID!, $user_id: ID) {
    assignSocialComment(id: $id, user_id: $user_id) {
      ...InboxCommentFields
    }
  }
  ${INBOX_FIELDS}
`;

export const SET_SOCIAL_COMMENT_STATUS = gql`
  mutation SetSocialCommentStatus($id: ID!, $status: SocialInboxStatus!) {
    setSocialCommentStatus(id: $id, status: $status) {
      ...InboxCommentFields
    }
  }
  ${INBOX_FIELDS}
`;

export const SUGGEST_SOCIAL_REPLY = gql`
  mutation SuggestSocialReply($id: ID!) {
    suggestSocialReply(id: $id) {
      text
      run_id
    }
  }
`;

export const REPLY_TO_SOCIAL_COMMENT = gql`
  mutation ReplyToSocialComment($id: ID!, $text: String!, $allow_placeholders: Boolean) {
    replyToSocialComment(id: $id, text: $text, allow_placeholders: $allow_placeholders) {
      ...InboxCommentFields
    }
  }
  ${INBOX_FIELDS}
`;
