import { gql } from '@/generated/graphql';

/**
 * CRM › Tools › WhatsApp Lead Generator — the portal page's own operations:
 * the gateway connection (URL + API key, link, QR, disconnect), the Users /
 * Groups / Communities browser, adding people to leads, and the background
 * extraction. The API key is never selected: the server keeps it.
 */
export const CrmAppWhatsappConnectionDocument = gql(`
  query CrmAppWhatsappConnection {
    waConnection { base_url has_api_key status phone last_error connected_at }
  }
`);

export const CrmAppWhatsappStatusDocument = gql(`
  query CrmAppWhatsappStatus {
    waStatus { status }
  }
`);

export const CrmAppWhatsappQrDocument = gql(`
  query CrmAppWhatsappQr {
    waQr { qr_code }
  }
`);

export const CrmAppWhatsappSaveConfigDocument = gql(`
  mutation CrmAppWhatsappSaveConfig($input: WaConfigInput!) {
    waSaveConfig(input: $input) { status }
  }
`);

export const CrmAppWhatsappGenerateApiKeyDocument = gql(`
  mutation CrmAppWhatsappGenerateApiKey($base_url: String) {
    waGenerateApiKey(base_url: $base_url) { connection { has_api_key } }
  }
`);

export const CrmAppWhatsappConnectDocument = gql(`
  mutation CrmAppWhatsappConnect($restart: Boolean) {
    waConnect(restart: $restart) { status }
  }
`);

export const CrmAppWhatsappDisconnectDocument = gql(`
  mutation CrmAppWhatsappDisconnect {
    waDisconnect { status }
  }
`);

export const CrmAppWhatsappCommunitiesDocument = gql(`
  query CrmAppWhatsappCommunities($input: WaPageInput) {
    waCommunities(input: $input) {
      total
      items { id community_jid name groups_count members_count }
    }
  }
`);

export const CrmAppWhatsappGroupsDocument = gql(`
  query CrmAppWhatsappGroups($input: WaPageInput) {
    waGroups(input: $input) {
      total
      items {
        id
        group_jid
        name
        community_name
        members_count
        visible_members
        is_announce
        is_admin
        group_created_at
        synced_at
        ai_city
        ai_area
        ai_topic
        ai_tags
        ai_user_type
      }
    }
  }
`);

/** Everyone the linked number can see: nothing here is a lead until it is picked and added. */
export const CrmAppWhatsappContactsDocument = gql(`
  query CrmAppWhatsappContacts($input: WaPageInput) {
    waContacts(input: $input) {
      total
      items {
        id
        phone
        display_name
        push_name
        verified_name
        number_hidden
        country
        groups { jid name community_name is_admin }
        admin_of
        messages_count
        last_message_at
        last_message_text
        is_business
        is_my_contact
        is_blocked
        is_lead
        is_duncit_user
        duncit_user { user_id full_name }
      }
    }
  }
`);

/** Every fact about one person. */
export const CrmAppWhatsappContactDocument = gql(`
  query CrmAppWhatsappContact($id: ID!) {
    waContact(id: $id) {
      id
      phone
      name
      display_name
      push_name
      short_name
      verified_name
      country
      source_account
      groups { jid name community_name is_admin }
      communities { jid name }
      admin_of
      messages_count
      last_message_at
      last_message_text
      is_business
      is_my_contact
      is_blocked
      is_lead
      extracted_at
      duncit_user { user_id full_name email phone profile_photo }
    }
  }
`);

/** The lead with a number: the contact's link to it, and whether they may be written to. */
export const CrmAppWhatsappLeadOfPhoneDocument = gql(`
  query CrmAppWhatsappLeadOfPhone($input: WaPageInput) {
    waUserLeads(input: $input) {
      items { id phone opted_out_at last_received_at }
    }
  }
`);

export const CrmAppWhatsappContactFacetsDocument = gql(`
  query CrmAppWhatsappContactFacets {
    waContactFacets {
      groups { value label count }
      communities { value label count }
    }
  }
`);

export const CrmAppWhatsappAddToLeadsDocument = gql(`
  mutation CrmAppWhatsappAddToLeads($input: WaAddContactsInput!) {
    waAddContactsToLeads(input: $input) { added already_leads skipped_hidden skipped_invalid }
  }
`);

export const CrmAppWhatsappSyncMembersDocument = gql(`
  mutation CrmAppWhatsappSyncMembers($group_jid: String!) {
    waSyncGroupMembers(group_jid: $group_jid)
  }
`);

export const CrmAppWhatsappFindHiddenDocument = gql(`
  mutation CrmAppWhatsappFindHidden {
    waResolveHiddenNumbers
  }
`);

export const CrmAppWhatsappExtractionDocument = gql(`
  query CrmAppWhatsappExtraction {
    waExtraction {
      id
      status
      total
      processed
      valid
      communities
      groups
      members
      hidden
      named
      already_leads
      duncit_users
      error
    }
  }
`);

export const CrmAppWhatsappStartExtractionDocument = gql(`
  mutation CrmAppWhatsappStartExtraction($input: WaExtractionInput) {
    waStartExtraction(input: $input) { id }
  }
`);

export const CrmAppWhatsappCancelExtractionDocument = gql(`
  mutation CrmAppWhatsappCancelExtraction {
    waCancelExtraction { id }
  }
`);
