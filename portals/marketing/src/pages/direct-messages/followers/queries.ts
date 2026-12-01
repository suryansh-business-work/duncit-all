import { gql } from '@apollo/client';
import type { SocialWindowState } from '../../inbox-page/dm.queries';
import type { SocialPlatform } from '../../social-accounts-page/queries';

export type SocialFollowerSource = 'NETWORK' | 'CHAT' | 'FILE';
export type SocialFollowerState = 'FOLLOWING' | 'LEFT';
export type SocialFollowerReach = 'NOW' | 'BY_HAND' | 'NONE';
export type SocialFollowerReason =
  | 'READY'
  | 'NEVER_WROTE'
  | 'WINDOW_CLOSED'
  | 'ACCOUNT_NOT_READY'
  | 'DMS_CLOSED'
  | 'NO_ID'
  | 'NO_API'
  | 'OPTED_OUT'
  | 'DO_NOT_MESSAGE'
  | 'LEFT'
  | 'TOO_SOON'
  | 'ALREADY_QUEUED'
  | 'DAILY_LIMIT'
  | 'INTERRUPTED'
  | 'SWITCHED_OFF'
  | 'REFUSED';
export type SocialFollowerMessageStatus = 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | 'CANCELLED';
export type SocialFollowerMessageWay = 'DIRECT' | 'BULK' | 'BY_HAND';
export type SocialFollowerReadStatus = 'RUNNING' | 'DONE' | 'PARTIAL' | 'FAILED';
export type SocialFollowerBlock = 'FILE_ONLY' | 'SWITCHED_OFF' | 'NEEDS_PERMISSION' | 'RECONNECT';
export type SocialFollowerSchedule = 'ALWAYS' | 'BETWEEN';

export interface SocialFollower {
  id: string;
  account_id: string;
  account_name: string;
  platform: SocialPlatform;
  username: string;
  name: string;
  avatar_url: string;
  profile_url: string;
  followers_count: number | null;
  verified: boolean;
  state: SocialFollowerState;
  sources: SocialFollowerSource[];
  followed_at: string | null;
  first_seen_at: string | null;
  do_not_message: boolean;
  last_messaged_at: string | null;
  messages_sent: number;
  reach: SocialFollowerReach;
  reason: SocialFollowerReason;
  conversation_id: string | null;
  window_state: SocialWindowState | null;
  window_closes_at: string | null;
  max_length: number | null;
}

/** One message to one follower: sent, waiting, refused, left out, or sent by hand. */
export interface SocialFollowerMessage {
  id: string;
  batch_id: string | null;
  follower_id: string;
  account_id: string;
  account_name: string;
  platform: SocialPlatform;
  username: string;
  name: string;
  text: string;
  way: SocialFollowerMessageWay;
  status: SocialFollowerMessageStatus;
  reason: SocialFollowerReason | null;
  error: string;
  conversation_id: string | null;
  by_name: string;
  created_at: string | null;
  due_at: string | null;
  finished_at: string | null;
}

/** One reading of an account's followers, or one file of them. */
export interface SocialFollowerRead {
  id: string;
  account_id: string;
  account_name: string;
  platform: SocialPlatform;
  source: SocialFollowerSource;
  status: SocialFollowerReadStatus;
  found: number;
  added: number;
  returned: number;
  left: number;
  skipped: number;
  error: string;
  file_name: string;
  /** Null for the scheduled reading. */
  by_name: string | null;
  started_at: string | null;
  finished_at: string | null;
}

/** A connected account and how its list of followers is kept. */
export interface SocialFollowerAccount {
  id: string;
  name: string;
  handle: string;
  avatar_url: string;
  platform: SocialPlatform;
  /** The network's own count; `listed` is how many of them are known here. */
  followers: number;
  listed: number;
  reachable: number;
  left_30_days: number;
  list_source: SocialFollowerSource;
  can_message: boolean;
  block: SocialFollowerBlock | null;
  missing_permission: string | null;
  reading: boolean;
  last_read: Pick<SocialFollowerRead, 'id' | 'status' | 'error' | 'started_at' | 'finished_at'> | null;
}

export interface SocialFollowerSettings {
  auto_read: boolean;
  read_every_hours: number;
  check_chats: boolean;
  x_followers: boolean;
  x_read_limit: number;
  bulk_enabled: boolean;
  bulk_max: number;
  bulk_gap_seconds: number;
  bulk_person_gap_days: number;
  bulk_schedule: SocialFollowerSchedule;
  /** HH:mm in the admin's time zone. */
  bulk_from: string;
  bulk_to: string;
  account_daily_limit: number;
}

export interface SocialFollowerLeftOut {
  reason: SocialFollowerReason;
  count: number;
}

export interface SocialFollowerBulkPreview {
  chosen: number;
  sendable: number;
  left_out: SocialFollowerLeftOut[];
}

export interface SocialFollowerFileRow {
  username: string;
  name?: string;
  followed_at?: string;
}

export interface ImportSocialFollowersInput {
  account_id: string;
  file_name: string;
  whole_list: boolean;
  rows: SocialFollowerFileRow[];
}

export interface SocialFollowerMessageInput {
  follower_id: string;
  text: string;
  allow_placeholders?: boolean;
}

export interface SocialFollowerBulkInput {
  follower_ids: string[];
  text: string;
}

const FOLLOWER_FIELDS = gql`
  fragment SocialFollowerFields on SocialFollower {
    id
    account_id
    account_name
    platform
    username
    name
    avatar_url
    profile_url
    followers_count
    verified
    state
    sources
    followed_at
    first_seen_at
    do_not_message
    last_messaged_at
    messages_sent
    reach
    reason
    conversation_id
    window_state
    window_closes_at
    max_length
  }
`;

const ACCOUNT_FIELDS = gql`
  fragment SocialFollowerAccountFields on SocialFollowerAccount {
    id
    name
    handle
    avatar_url
    platform
    followers
    listed
    reachable
    left_30_days
    list_source
    can_message
    block
    missing_permission
    reading
    last_read {
      id
      status
      error
      started_at
      finished_at
    }
  }
`;

const SETTINGS_FIELDS = gql`
  fragment SocialFollowerSettingsFields on SocialFollowerSettings {
    auto_read
    read_every_hours
    check_chats
    x_followers
    x_read_limit
    bulk_enabled
    bulk_max
    bulk_gap_seconds
    bulk_person_gap_days
    bulk_schedule
    bulk_from
    bulk_to
    account_daily_limit
  }
`;

const SEND_FIELDS = gql`
  fragment SocialFollowerSendFields on SocialFollowerSend {
    message {
      id
      status
    }
    follower {
      ...SocialFollowerFields
    }
  }
  ${FOLLOWER_FIELDS}
`;

/** The accounts and the settings: one request for the page. */
export const SOCIAL_FOLLOWERS_SETUP = gql`
  query SocialFollowersSetup {
    socialFollowerAccounts {
      ...SocialFollowerAccountFields
    }
    socialFollowerSettings {
      ...SocialFollowerSettingsFields
    }
  }
  ${ACCOUNT_FIELDS}
  ${SETTINGS_FIELDS}
`;

export interface SocialFollowersSetup {
  socialFollowerAccounts: SocialFollowerAccount[];
  socialFollowerSettings: SocialFollowerSettings;
}

export const SOCIAL_FOLLOWERS_TABLE = gql`
  query SocialFollowersTable($query: TableQueryInput, $platform: SocialPlatform, $reachable: Boolean) {
    socialFollowersTable(query: $query, platform: $platform, reachable: $reachable) {
      rows {
        ...SocialFollowerFields
      }
      total
      page
      page_size
    }
  }
  ${FOLLOWER_FIELDS}
`;

export const SOCIAL_FOLLOWER_MESSAGES_TABLE = gql`
  query SocialFollowerMessagesTable($query: TableQueryInput) {
    socialFollowerMessagesTable(query: $query) {
      rows {
        id
        batch_id
        follower_id
        account_id
        account_name
        platform
        username
        name
        text
        way
        status
        reason
        error
        conversation_id
        by_name
        created_at
        due_at
        finished_at
      }
      total
      page
      page_size
    }
  }
`;

export const SOCIAL_FOLLOWER_READS_TABLE = gql`
  query SocialFollowerReadsTable($query: TableQueryInput) {
    socialFollowerReadsTable(query: $query) {
      rows {
        id
        account_id
        account_name
        platform
        source
        status
        found
        added
        returned
        left
        skipped
        error
        file_name
        by_name
        started_at
        finished_at
      }
      total
      page
      page_size
    }
  }
`;

export const SOCIAL_FOLLOWER_BULK_PREVIEW = gql`
  query SocialFollowerBulkPreview($follower_ids: [ID!]!) {
    socialFollowerBulkPreview(follower_ids: $follower_ids) {
      chosen
      sendable
      left_out {
        reason
        count
      }
    }
  }
`;

export const UPDATE_SOCIAL_FOLLOWER_SETTINGS = gql`
  mutation UpdateSocialFollowerSettings($input: SocialFollowerSettingsInput!) {
    updateSocialFollowerSettings(input: $input) {
      ...SocialFollowerSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

/** Read an account's followers from its network now. It goes on after the answer. */
export const READ_SOCIAL_FOLLOWERS = gql`
  mutation ReadSocialFollowers($account_id: ID!) {
    readSocialFollowers(account_id: $account_id) {
      ...SocialFollowerAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;

export const IMPORT_SOCIAL_FOLLOWERS = gql`
  mutation ImportSocialFollowers($input: ImportSocialFollowersInput!) {
    importSocialFollowers(input: $input) {
      id
      found
      added
      left
      skipped
    }
  }
`;

export const SEND_SOCIAL_FOLLOWER_MESSAGE = gql`
  mutation SendSocialFollowerMessage($input: SocialFollowerMessageInput!) {
    sendSocialFollowerMessage(input: $input) {
      ...SocialFollowerSendFields
    }
  }
  ${SEND_FIELDS}
`;

/** A message a person sent by hand in the network's own app. Nothing is sent. */
export const RECORD_SOCIAL_FOLLOWER_MESSAGE = gql`
  mutation RecordSocialFollowerMessage($input: SocialFollowerMessageInput!) {
    recordSocialFollowerMessage(input: $input) {
      ...SocialFollowerSendFields
    }
  }
  ${SEND_FIELDS}
`;

export const QUEUE_SOCIAL_FOLLOWER_MESSAGES = gql`
  mutation QueueSocialFollowerMessages($input: SocialFollowerBulkInput!) {
    queueSocialFollowerMessages(input: $input) {
      batch_id
      sendable
    }
  }
`;

export const CANCEL_SOCIAL_FOLLOWER_MESSAGES = gql`
  mutation CancelSocialFollowerMessages($batch_id: ID!) {
    cancelSocialFollowerMessages(batch_id: $batch_id)
  }
`;

export const SET_SOCIAL_FOLLOWERS_DO_NOT_MESSAGE = gql`
  mutation SetSocialFollowersDoNotMessage($ids: [ID!]!, $value: Boolean!) {
    setSocialFollowersDoNotMessage(ids: $ids, value: $value)
  }
`;
