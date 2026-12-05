import { gql } from '@/generated/graphql';

/**
 * CRM › Tools › WhatsApp Lead Generator — the portal page's own operations:
 * the linked accounts (add, QR or code, start, disconnect, log out), the Users /
 * Groups / Communities browser, adding people to leads, and the background
 * extraction. The gateway's address and key stay on the server.
 */
export const CrmAppWhatsappAccountFieldsFragment = gql(`
  fragment CrmAppWhatsappAccountFields on WaConnection {
    id
    status
    phone
    name
    is_linked
    engine
    last_error
    connected_at
  }
`);

/** Every account; `refresh` asks the gateway about each first. */
export const CrmAppWhatsappAccountsDocument = gql(`
  query CrmAppWhatsappAccounts($refresh: Boolean) {
    waAccounts(refresh: $refresh) { ...CrmAppWhatsappAccountFields }
  }
`);

export const CrmAppWhatsappQrDocument = gql(`
  query CrmAppWhatsappQr($account_id: ID) {
    waQr(account_id: $account_id) { qr_code }
  }
`);

/** The engines an account can be linked on; Baileys, when this stack runs it, is the one that can create groups. */
export const CrmAppWhatsappEnginesDocument = gql(`
  query CrmAppWhatsappEngines {
    waEngines { id available }
  }
`);

/** A new free place; `engine` links it on that engine (the server's default when left out). */
export const CrmAppWhatsappAddAccountDocument = gql(`
  mutation CrmAppWhatsappAddAccount($engine: String) {
    waAddAccount(engine: $engine) { id }
  }
`);

/** Starts an account's session; `restart` stops a stuck engine first. */
export const CrmAppWhatsappConnectDocument = gql(`
  mutation CrmAppWhatsappConnect($restart: Boolean, $account_id: ID) {
    waConnect(restart: $restart, account_id: $account_id) { id }
  }
`);

export const CrmAppWhatsappDisconnectDocument = gql(`
  mutation CrmAppWhatsappDisconnect($account_id: ID) {
    waDisconnect(account_id: $account_id) { id }
  }
`);

export const CrmAppWhatsappLogoutDocument = gql(`
  mutation CrmAppWhatsappLogout($account_id: ID) {
    waLogout(account_id: $account_id) { id }
  }
`);

export const CrmAppWhatsappCancelLinkingDocument = gql(`
  mutation CrmAppWhatsappCancelLinking($account_id: ID) {
    waCancelLinking(account_id: $account_id)
  }
`);

export const CrmAppWhatsappPairingCodeDocument = gql(`
  mutation CrmAppWhatsappPairingCode($phone: String!, $account_id: ID) {
    waPairingCode(phone: $phone, account_id: $account_id)
  }
`);

export const CrmAppWhatsappCommunitiesDocument = gql(`
  query CrmAppWhatsappCommunities($input: WaPageInput) {
    waCommunities(input: $input) {
      total
      items { id community_jid name groups_count members_count accounts }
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
        accounts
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

/** Everyone the linked accounts can see: nothing here is a lead until it is picked and added. */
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
        communities { jid name }
        groups_count
        admin_of
        messages_count
        last_message_at
        last_message_text
        is_business
        is_my_contact
        is_blocked
        is_lead
        is_duncit_user
        accounts
        extracted_at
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
  query CrmAppWhatsappContactFacets($account: String) {
    waContactFacets(account: $account) {
      accounts { value label count }
      groups { value label count }
      communities { value label count }
      countries { value label count }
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
      account_phone
      accounts_total
      accounts_done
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
