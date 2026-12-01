import { gql } from '@/generated/graphql';

/**
 * CRM › WhatsApp Leads › Bulk sends: who a message would reach, creating one,
 * following it, and starting, pausing or cancelling it.
 */
export const CrmAppWaBroadcastFieldsFragment = gql(`
  fragment CrmAppWaBroadcastFields on WaBroadcast {
    id
    account_phone
    name
    status
    pause_reason
    kind
    text
    media_url
    file_name
    total
    sent
    failed
    skipped
    pending
    replied
    created_by_name
    created_at
    started_at
    finished_at
    next_send_at
    days_left
  }
`);

export const CrmAppWaBroadcastsDocument = gql(`
  query CrmAppWaBroadcasts($input: WaPageInput) {
    waBroadcasts(input: $input) {
      total
      items { ...CrmAppWaBroadcastFields }
    }
  }
`);

export const CrmAppWaBroadcastDocument = gql(`
  query CrmAppWaBroadcast($id: ID!) {
    waBroadcast(id: $id) { ...CrmAppWaBroadcastFields }
  }
`);

export const CrmAppWaRecipientsDocument = gql(`
  query CrmAppWaRecipients($id: ID!, $input: WaPageInput) {
    waBroadcastRecipients(id: $id, input: $input) {
      total
      items { id lead_id phone name status reason sent_at replied_at }
    }
  }
`);

export const CrmAppWaSetBroadcastStatusDocument = gql(`
  mutation CrmAppWaSetBroadcastStatus($id: ID!, $action: String!) {
    waSetBroadcastStatus(id: $id, action: $action) { ...CrmAppWaBroadcastFields }
  }
`);

export const CrmAppWaPreviewBroadcastDocument = gql(`
  query CrmAppWaPreviewBroadcast($selection: WaSelectionInput!, $text: String, $account_id: ID) {
    waPreviewBroadcast(selection: $selection, text: $text, account_id: $account_id) {
      matched
      eligible
      do_not_campaign
      opted_out
      cooldown
      not_on_whatsapp
      blocked
      first_contacts
      per_day
      days
      warnings
      sample { phone name text }
    }
  }
`);

export const CrmAppWaCreateBroadcastDocument = gql(`
  mutation CrmAppWaCreateBroadcast($input: WaBroadcastInput!) {
    waCreateBroadcast(input: $input) { id status }
  }
`);
