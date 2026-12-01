import { gql } from '@apollo/client';
import type { WaAiJob, WaGatewayLog, WaLeadList, WaLeadMessage, WaLogSummary, WaSafety } from '@duncit/gql-types';

/** CRM › WhatsApp: what the Lead Generator and the Leads page both read and do (limits, logs, chat, AI tagging, lists). */

// Every document that reads the sending limits asks for the same fields: WaSafety has no id, so a
// document asking for fewer would overwrite what another one put in the cache.
const SAFETY_FIELDS = gql`
  fragment WaSafetyFields on WaSafety {
    account_id
    account_phone
    daily_limit
    hourly_limit
    new_contacts_daily_limit
    min_gap_seconds
    max_gap_seconds
    send_from
    send_until
    cooldown_days
    max_consecutive_failures
    check_numbers
    opt_out_keywords
    opt_out_footer
    auto_pause
    sync_messages
    sent_today
    sent_last_hour
    new_contacts_today
    consecutive_failures
    next_send_at
    health
    reasons
  }
`;

/** The header: the number's health and how many logs are open, in one request. */
export const WA_OPS_STATUS = gql`
  ${SAFETY_FIELDS}
  query WaOpsStatus {
    waSafety {
      ...WaSafetyFields
    }
    waLogSummary {
      open_errors
      open_warnings
      last_error_at
    }
  }
`;

export const WA_SAFETY = gql`
  ${SAFETY_FIELDS}
  query WaSafety($account_id: ID) {
    waSafety(account_id: $account_id) {
      ...WaSafetyFields
    }
  }
`;

export const WA_SAVE_SAFETY = gql`
  ${SAFETY_FIELDS}
  mutation WaSaveSafety($input: WaSafetyInput!) {
    waSaveSafety(input: $input) {
      ...WaSafetyFields
    }
  }
`;

const LOG_FIELDS = gql`
  fragment WaGatewayLogFields on WaGatewayLog {
    id
    account_id
    level
    source
    code
    message
    detail
    action
    count
    first_at
    last_at
    ai_advice
    resolved_at
    resolved_by_name
    resolved_note
  }
`;

export const WA_GATEWAY_LOGS = gql`
  ${LOG_FIELDS}
  query WaGatewayLogs($input: WaPageInput) {
    waGatewayLogs(input: $input) {
      total
      items {
        ...WaGatewayLogFields
      }
    }
  }
`;

export const WA_EXPLAIN_GATEWAY_LOG = gql`
  ${LOG_FIELDS}
  mutation WaExplainGatewayLog($id: ID!) {
    waExplainGatewayLog(id: $id) {
      ...WaGatewayLogFields
    }
  }
`;

export const WA_RESOLVE_GATEWAY_LOGS = gql`
  mutation WaResolveGatewayLogs($ids: [ID!]!, $note: String) {
    waResolveGatewayLogs(ids: $ids, note: $note)
  }
`;

export const WA_PAUSE_ALL_BROADCASTS = gql`
  mutation WaPauseAllBroadcasts {
    waPauseAllBroadcasts
  }
`;

const MESSAGE_FIELDS = gql`
  fragment WaLeadMessageFields on WaLeadMessage {
    id
    account_phone
    direction
    group_name
    kind
    text
    media_url
    file_name
    mime_type
    has_media
    status
    error
    sent_by_name
    broadcast_id
    sent_at
  }
`;

export const WA_MESSAGES = gql`
  ${MESSAGE_FIELDS}
  query WaMessages($phone: String!, $scope: String, $page: Int, $page_size: Int) {
    waMessages(phone: $phone, scope: $scope, page: $page, page_size: $page_size) {
      total
      page
      items {
        ...WaLeadMessageFields
      }
    }
  }
`;

export const WA_SYNC_MESSAGES = gql`
  mutation WaSyncMessages($phone: String!) {
    waSyncMessages(phone: $phone)
  }
`;

export const WA_MESSAGE_MEDIA = gql`
  query WaMessageMedia($id: ID!) {
    waMessageMedia(id: $id) {
      mime_type
      base64
    }
  }
`;

export const WA_SEND_MESSAGE = gql`
  ${MESSAGE_FIELDS}
  mutation WaSendMessage($input: WaSendMessageInput!) {
    waSendMessage(input: $input) {
      ...WaLeadMessageFields
    }
  }
`;

export const WA_PROFILE_PICTURE = gql`
  query WaProfilePicture($phone: String!) {
    waProfilePicture(phone: $phone)
  }
`;

export const WA_AI_WRITE_MESSAGE = gql`
  mutation WaAiWriteMessage($input: WaAiMessageInput!) {
    waAiWriteMessage(input: $input) {
      text
    }
  }
`;

/** Every list with its saved filter and counts; the pickers offer the MANUAL ones. */
export const WA_LEAD_LISTS = gql`
  query WaLeadLists {
    waLeadLists {
      id
      name
      description
      kind
      leads_count
      sendable_count
      updated_at
      filter {
        match
        rules {
          field
          op
          value
          values
        }
        groups {
          match
          rules {
            field
            op
            value
            values
          }
        }
      }
    }
  }
`;

const AI_JOB_FIELDS = gql`
  fragment WaAiJobFields on WaAiJob {
    id
    mode
    status
    total
    processed
    tagged
    error
    started_at
    finished_at
  }
`;

export const WA_AI_JOB = gql`
  ${AI_JOB_FIELDS}
  query WaAiJob {
    waAiJob {
      ...WaAiJobFields
    }
  }
`;

export const WA_START_AI_TAGGING = gql`
  ${AI_JOB_FIELDS}
  mutation WaStartAiTagging($input: WaAiTagInput!) {
    waStartAiTagging(input: $input) {
      ...WaAiJobFields
    }
  }
`;

export const WA_CANCEL_AI_TAGGING = gql`
  ${AI_JOB_FIELDS}
  mutation WaCancelAiTagging {
    waCancelAiTagging {
      ...WaAiJobFields
    }
  }
`;

export type WaSafetyView = Omit<WaSafety, '__typename'>;
export type WaLogSummaryView = Omit<WaLogSummary, '__typename'>;
export interface WaOpsStatusData {
  waSafety: WaSafetyView;
  waLogSummary: WaLogSummaryView;
}
export type WaGatewayLogRow = Omit<WaGatewayLog, '__typename'>;
export interface WaGatewayLogsData {
  waGatewayLogs: { total: number; items: WaGatewayLogRow[] };
}
export type WaChatMessage = Omit<WaLeadMessage, '__typename' | 'phone' | 'chat_jid' | 'group_jid'>;
export interface WaMessagesData {
  waMessages: { total: number; page: number; items: WaChatMessage[] };
}
export type WaLeadListRow = Omit<WaLeadList, '__typename'>;
export type WaAiJobView = Omit<WaAiJob, '__typename'>;

/** How often the header re-reads the number's health and the open logs. */
export const WA_HEADER_POLL_MS = 60_000;
/** Messages of one page of a chat. */
export const WA_CHAT_PAGE_SIZE = 30;
