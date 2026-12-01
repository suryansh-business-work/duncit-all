import { gql } from '@/generated/graphql';

/**
 * CRM › User Leads › WhatsApp Leads — the portal page's own operations: the
 * counts, the paged and filtered list, one lead, add, edit, bulk edit, delete,
 * the saved lists, AI filters and the clean-up. Bulk sends are in waBroadcasts.ts.
 */
export const CrmAppUserLeadStatsDocument = gql(`
  query CrmAppUserLeadStats {
    waLeadStats { total_leads total_communities total_groups total_contacts }
  }
`);

export const CrmAppUserLeadsDocument = gql(`
  query CrmAppUserLeads($input: WaPageInput) {
    waUserLeads(input: $input) {
      total
      items {
        id
        phone
        name
        push_name
        imported_at
        country
        city
        area
        user_type
        tags
        ai_tags
        stage
        number_status
        is_duncit_user
        do_not_campaign
        opted_out_at
        messages_sent
        messages_received
        group_messages
        last_received_at
        last_message_at
        last_message_text
        source_communities { jid name }
        source_groups { jid name community_name }
      }
    }
  }
`);

export const CrmAppUserLeadDocument = gql(`
  query CrmAppUserLead($id: ID!) {
    waUserLead(id: $id) {
      id
      phone
      name
      push_name
      source_account
      imported_at
      is_business
      is_my_contact
      is_group_admin
      country
      city
      area
      state
      user_type
      language
      tags
      ai_tags
      ai_summary
      ai_confidence
      ai_tagged_at
      stage
      notes
      list_ids
      do_not_campaign
      do_not_campaign_reason
      do_not_campaign_at
      do_not_campaign_by
      opted_out_at
      number_status
      number_checked_at
      is_duncit_user
      messages_sent
      messages_received
      group_messages
      last_sent_at
      last_received_at
      last_message_at
      last_message_text
      has_replied
      source_communities { jid name }
      source_groups { jid name community_name }
      duncit_user { user_id full_name email phone profile_photo }
    }
  }
`);

export const CrmAppCreateUserLeadDocument = gql(`
  mutation CrmAppCreateUserLead($input: WaCreateUserLeadInput!) {
    waCreateUserLead(input: $input) { id }
  }
`);

export const CrmAppUpdateUserLeadDocument = gql(`
  mutation CrmAppUpdateUserLead($id: ID!, $input: WaUpdateUserLeadInput!) {
    waUpdateUserLead(id: $id, input: $input) { id }
  }
`);

export const CrmAppDeleteUserLeadDocument = gql(`
  mutation CrmAppDeleteUserLead($id: ID!) {
    waDeleteUserLead(id: $id)
  }
`);

export const CrmAppDeleteUserLeadsDocument = gql(`
  mutation CrmAppDeleteUserLeads($ids: [ID!]!) {
    waDeleteUserLeads(ids: $ids)
  }
`);

export const CrmAppDeleteSelectedUserLeadsDocument = gql(`
  mutation CrmAppDeleteSelectedUserLeads($selection: WaSelectionInput!, $expected: Int!) {
    waDeleteSelectedUserLeads(selection: $selection, expected: $expected)
  }
`);

export const CrmAppCleanUserLeadsDocument = gql(`
  mutation CrmAppCleanUserLeads {
    waCleanData { removed_invalid removed_duplicates removed_contacts remaining }
  }
`);

/** Leads from an .xlsx, .xls or .csv file, base64. */
export const CrmAppImportUserLeadsDocument = gql(`
  mutation CrmAppImportUserLeads($file_base64: String!) {
    waImportUserLeads(file_base64: $file_base64) { imported duplicates skipped }
  }
`);

/** Every lead of a view as an Excel file, base64. */
export const CrmAppExportUserLeadsDocument = gql(`
  query CrmAppExportUserLeads($query: WaPageInput) {
    waExportUserLeads(query: $query)
  }
`);

export const CrmAppCheckUserLeadNumberDocument = gql(`
  mutation CrmAppCheckUserLeadNumber($id: ID!) {
    waCheckNumber(id: $id) { id number_status number_checked_at }
  }
`);

export const CrmAppUserLeadInsightDocument = gql(`
  mutation CrmAppUserLeadInsight($id: ID!) {
    waAiLeadInsight(id: $id) { summary intent next_step suggested_reply }
  }
`);

export const CrmAppCountUserLeadsDocument = gql(`
  query CrmAppCountUserLeads($query: WaPageInput) {
    waCountLeads(query: $query)
  }
`);

/** What the leads hold now, with counts: the filter pickers and the words the forms offer. */
export const CrmAppUserLeadFacetsDocument = gql(`
  query CrmAppUserLeadFacets {
    waLeadFacets {
      cities { value label count }
      areas { value label count }
      states { value label count }
      countries { value label count }
      user_types { value label count }
      languages { value label count }
      tags { value label count }
      groups { value label count }
      communities { value label count }
      stages { value label count }
    }
  }
`);

export const CrmAppBulkUpdateUserLeadsDocument = gql(`
  mutation CrmAppBulkUpdateUserLeads($input: WaBulkLeadUpdateInput!) {
    waBulkUpdateLeads(input: $input)
  }
`);

export const CrmAppSaveUserLeadListDocument = gql(`
  mutation CrmAppSaveUserLeadList($id: ID, $input: WaLeadListInput!) {
    waSaveLeadList(id: $id, input: $input) { id name }
  }
`);

export const CrmAppDeleteUserLeadListDocument = gql(`
  mutation CrmAppDeleteUserLeadList($id: ID!) {
    waDeleteLeadList(id: $id)
  }
`);

export const CrmAppAiFilterUserLeadsDocument = gql(`
  mutation CrmAppAiFilterUserLeads($prompt: String!) {
    waAiFilter(prompt: $prompt) {
      explanation
      matches
      filter { ...CrmAppWaFilterFields }
    }
  }
`);

export const CrmAppSuggestUserLeadListsDocument = gql(`
  mutation CrmAppSuggestUserLeadLists {
    waAiSuggestLists {
      name
      description
      leads_count
      filter { ...CrmAppWaFilterFields }
    }
  }
`);
