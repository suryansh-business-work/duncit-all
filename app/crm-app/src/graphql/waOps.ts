import { gql } from '@/generated/graphql';

/**
 * CRM › WhatsApp: what the Lead Generator and the WhatsApp Leads screens both
 * read and do — sending limits, the gateway log, one person's chat, AI tagging
 * and the lead lists. The portal's waOps.gql.ts, operation for operation.
 */
export const CrmAppWaSafetyFieldsFragment = gql(`
  fragment CrmAppWaSafetyFields on WaSafety {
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
`);

/** The header: the number's health and how many logs are open, in one request. */
export const CrmAppWaOpsStatusDocument = gql(`
  query CrmAppWaOpsStatus {
    waSafety { health reasons }
    waLogSummary { open_errors open_warnings }
  }
`);

export const CrmAppWaSafetyDocument = gql(`
  query CrmAppWaSafety($account_id: ID) {
    waSafety(account_id: $account_id) { ...CrmAppWaSafetyFields }
  }
`);

export const CrmAppWaSaveSafetyDocument = gql(`
  mutation CrmAppWaSaveSafety($input: WaSafetyInput!) {
    waSaveSafety(input: $input) { account_id }
  }
`);

export const CrmAppWaGatewayLogFieldsFragment = gql(`
  fragment CrmAppWaGatewayLogFields on WaGatewayLog {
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
`);

export const CrmAppWaGatewayLogsDocument = gql(`
  query CrmAppWaGatewayLogs($input: WaPageInput) {
    waGatewayLogs(input: $input) {
      total
      items { ...CrmAppWaGatewayLogFields }
    }
  }
`);

export const CrmAppWaExplainLogDocument = gql(`
  mutation CrmAppWaExplainLog($id: ID!) {
    waExplainGatewayLog(id: $id) { ...CrmAppWaGatewayLogFields }
  }
`);

export const CrmAppWaResolveLogsDocument = gql(`
  mutation CrmAppWaResolveLogs($ids: [ID!]!, $note: String) {
    waResolveGatewayLogs(ids: $ids, note: $note)
  }
`);

export const CrmAppWaPauseAllDocument = gql(`
  mutation CrmAppWaPauseAll {
    waPauseAllBroadcasts
  }
`);

export const CrmAppWaMessageFieldsFragment = gql(`
  fragment CrmAppWaMessageFields on WaLeadMessage {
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
`);

export const CrmAppWaMessagesDocument = gql(`
  query CrmAppWaMessages($phone: String!, $scope: String, $page: Int, $page_size: Int) {
    waMessages(phone: $phone, scope: $scope, page: $page, page_size: $page_size) {
      total
      items { ...CrmAppWaMessageFields }
    }
  }
`);

export const CrmAppWaSyncMessagesDocument = gql(`
  mutation CrmAppWaSyncMessages($phone: String!) {
    waSyncMessages(phone: $phone)
  }
`);

export const CrmAppWaMessageMediaDocument = gql(`
  query CrmAppWaMessageMedia($id: ID!) {
    waMessageMedia(id: $id) { mime_type base64 }
  }
`);

export const CrmAppWaSendMessageDocument = gql(`
  mutation CrmAppWaSendMessage($input: WaSendMessageInput!) {
    waSendMessage(input: $input) { id status error }
  }
`);

export const CrmAppWaProfilePictureDocument = gql(`
  query CrmAppWaProfilePicture($phone: String!) {
    waProfilePicture(phone: $phone)
  }
`);

export const CrmAppWaAiWriteDocument = gql(`
  mutation CrmAppWaAiWrite($input: WaAiMessageInput!) {
    waAiWriteMessage(input: $input) { text }
  }
`);

export const CrmAppWaFilterFieldsFragment = gql(`
  fragment CrmAppWaFilterFields on WaLeadFilter {
    match
    rules { field op value values }
    groups { match rules { field op value values } }
  }
`);

/** Every list with its saved filter and counts; the pickers offer the MANUAL ones. */
export const CrmAppWaLeadListsDocument = gql(`
  query CrmAppWaLeadLists {
    waLeadLists {
      id
      name
      description
      kind
      leads_count
      sendable_count
      updated_at
      filter { ...CrmAppWaFilterFields }
    }
  }
`);

export const CrmAppWaAiJobFieldsFragment = gql(`
  fragment CrmAppWaAiJobFields on WaAiJob {
    id
    mode
    status
    total
    processed
    tagged
    error
  }
`);

export const CrmAppWaAiJobDocument = gql(`
  query CrmAppWaAiJob {
    waAiJob { ...CrmAppWaAiJobFields }
  }
`);

export const CrmAppWaStartAiTaggingDocument = gql(`
  mutation CrmAppWaStartAiTagging($input: WaAiTagInput!) {
    waStartAiTagging(input: $input) { ...CrmAppWaAiJobFields }
  }
`);

export const CrmAppWaCancelAiTaggingDocument = gql(`
  mutation CrmAppWaCancelAiTagging {
    waCancelAiTagging { ...CrmAppWaAiJobFields }
  }
`);
