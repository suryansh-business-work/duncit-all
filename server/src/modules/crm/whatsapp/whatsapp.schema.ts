import gql from 'graphql-tag';

export const waLeadsTypeDefs = gql`
  enum WaStatus {
    DISCONNECTED
    CONNECTING
    CONNECTED
    ERROR
  }

  "Gateway connection config + live session status (the API key is never returned)."
  type WaConnection {
    base_url: String!
    session_id: String!
    has_api_key: Boolean!
    status: WaStatus!
    phone: String
    last_error: String
    connected_at: String
  }

  type WaQr {
    qr_code: String
    status: WaStatus!
  }

  "Result of generating a fresh gateway API key (the key is returned once)."
  type WaGeneratedKey {
    api_key: String!
    connection: WaConnection!
  }

  input WaConfigInput {
    base_url: String
    api_key: String
    session_id: String
  }

  "Server-side pagination / search / sort options for the cache lists."
  input WaPageInput {
    search: String
    page: Int
    page_size: Int
    sort_by: String
    sort_dir: String
    community_jid: String
    "Only contacts of this group (waContacts)."
    group_jid: String
    "Column filters — honoured by waUserLeads, waContacts, waGroups, waBroadcasts and waGatewayLogs."
    filters: [TableFilterInput!]
    "Nested AND / OR rules on top of the column filters (waUserLeads)."
    advanced: WaLeadFilterInput
    "Only leads of this list: its manual members, or what its saved filter matches (waUserLeads)."
    list_id: ID
  }

  type WaCommunity {
    id: ID!
    community_jid: String!
    name: String!
    groups_count: Int!
    members_count: Int!
  }
  type WaCommunityPage {
    items: [WaCommunity!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WaGroup {
    id: ID!
    group_jid: String!
    name: String!
    community_jid: String
    community_name: String
    members_count: Int!
    "Members whose number WhatsApp shows the linked account."
    visible_members: Int!
    description: String
    "Only admins can post."
    is_announce: Boolean!
    "The linked account is an admin."
    is_admin: Boolean!
    group_created_at: String
    synced_at: String
    ai_city: String
    ai_area: String
    ai_topic: String
    ai_tags: [String!]!
    ai_user_type: String
  }
  type WaGroupPage {
    items: [WaGroup!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WaContact {
    id: ID!
    contact_jid: String!
    phone: String!
    name: String!
    push_name: String
    is_business: Boolean!
    short_name: String
    verified_name: String
    "The best of the names above; empty when WhatsApp shows none."
    display_name: String!
    is_my_contact: Boolean!
    is_blocked: Boolean!
    "WhatsApp hides this member's number; phone is empty."
    number_hidden: Boolean!
    country: String
    groups: [WaMemberRef!]!
    communities: [WaSourceRef!]!
    groups_count: Int!
    admin_of: Int!
    messages_count: Int!
    last_message_at: String
    last_message_text: String
    source_account: String
    is_lead: Boolean!
    is_duncit_user: Boolean!
    extracted_at: String
    "The Duncit account with this number, or null."
    duncit_user: CrmMatchedUser
  }
  "A group a contact belongs to."
  type WaMemberRef {
    jid: String!
    name: String!
    "The community the group belongs to; null when it stands alone."
    community_name: String
    is_admin: Boolean!
  }
  type WaContactPage {
    items: [WaContact!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WaMember {
    jid: String!
    phone: String!
    name: String!
    is_business: Boolean!
  }

  type WaSourceRef {
    jid: String!
    name: String!
    "For a group: the community it belongs to; null when it stands alone."
    community_name: String
  }

  type WaUserLead {
    id: ID!
    phone: String!
    name: String!
    contact_jid: String
    source_account: String
    source_communities: [WaSourceRef!]!
    source_groups: [WaSourceRef!]!
    imported_at: String
    push_name: String
    is_business: Boolean!
    is_my_contact: Boolean!
    is_group_admin: Boolean!
    country: String
    city: String
    area: String
    state: String
    user_type: String
    language: String
    tags: [String!]!
    ai_tags: [String!]!
    ai_summary: String
    ai_confidence: Float!
    ai_tagged_at: String
    stage: String!
    notes: String
    list_ids: [ID!]!
    do_not_campaign: Boolean!
    do_not_campaign_reason: String
    do_not_campaign_at: String
    do_not_campaign_by: String
    opted_out_at: String
    "UNKNOWN, ON_WHATSAPP or NOT_ON_WHATSAPP"
    number_status: String!
    number_checked_at: String
    is_duncit_user: Boolean!
    messages_sent: Int!
    messages_received: Int!
    group_messages: Int!
    last_sent_at: String
    last_received_at: String
    last_message_at: String
    last_message_text: String
    has_replied: Boolean!
    "The Duncit account with this number, or null."
    duncit_user: CrmMatchedUser
  }
  type WaUserLeadPage {
    items: [WaUserLead!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Top-of-page dashboard counters."
  type WaLeadStats {
    total_leads: Int!
    total_communities: Int!
    total_groups: Int!
    total_contacts: Int!
  }

  type WaSyncResult {
    communities: Int!
    groups: Int!
    contacts: Int!
    leads: Int!
    valid: Int!
    invalid: Int!
    duplicates: Int!
  }

  "Background extraction job — live progress + quality breakdown."
  type WaExtraction {
    id: ID!
    status: String!
    phase: String!
    total: Int!
    processed: Int!
    valid: Int!
    invalid: Int!
    duplicates: Int!
    communities: Int!
    groups: Int!
    leads_created: Int!
    "Group memberships read."
    members: Int!
    "Members whose number WhatsApp hides."
    hidden: Int!
    "Contacts with a name."
    named: Int!
    already_leads: Int!
    duncit_users: Int!
    error: String
    started_at: String
    finished_at: String
  }

  type WaImportResult {
    imported: Int!
    duplicates: Int!
    skipped: Int!
  }

  "Result of a database-level cleanup."
  type WaCleanResult {
    removed_invalid: Int!
    removed_duplicates: Int!
    removed_contacts: Int!
    remaining: Int!
  }

  input WaCreateUserLeadInput {
    phone: String!
    name: String
    source_account: String
  }

  input WaUpdateUserLeadInput {
    name: String
    phone: String
    city: String
    area: String
    state: String
    user_type: String
    language: String
    tags: [String!]
    stage: String
    notes: String
    list_ids: [ID!]
    do_not_campaign: Boolean
    do_not_campaign_reason: String
  }

  "What an extraction also reads."
  input WaExtractionInput {
    "Read each group's recent messages too, for members' names and what they wrote. Slower."
    read_messages: Boolean
  }

  extend type Query {
    "Stored gateway config + last-known status (no network call)."
    waConnection: WaConnection!
    "Refreshes the session status from the gateway, then returns it."
    waStatus: WaConnection!
    "Current QR data URL to scan + session status."
    waQr: WaQr!
    "Dashboard counters (leads / communities / groups / contacts)."
    waLeadStats: WaLeadStats!
    "Cached communities (paginated + searchable)."
    waCommunities(input: WaPageInput): WaCommunityPage!
    "Cached groups (paginated, searchable, filterable by community)."
    waGroups(input: WaPageInput): WaGroupPage!
    "Cached contacts (paginated + searchable)."
    waContacts(input: WaPageInput): WaContactPage!
    "Generated user leads (paginated, searchable, sortable)."
    waUserLeads(input: WaPageInput): WaUserLeadPage!
    "One WhatsApp lead with everything known about it."
    waUserLead(id: ID!): WaUserLead
    "Live-fetch a group's members. Nothing becomes a lead until it is picked (waAddContactsToLeads)."
    waGroupMembers(group_jid: String!): [WaMember!]!
    "Export user leads as a base64 .xlsx: every lead, those matching search, or those matching query."
    waExportUserLeads(search: String, query: WaPageInput): String!
    "Latest background extraction job (for progress polling)."
    waExtraction: WaExtraction
  }

  extend type Mutation {
    "Save the gateway URL / API key. The URL must be http(s) and a new key must be accepted by the gateway."
    waSaveConfig(input: WaConfigInput!): WaConnection!
    """
    Mint a dedicated gateway API key and save it. Both arguments are optional: with no
    master_key the server's own gateway master key is used, so nobody copies a key by hand.
    """
    waGenerateApiKey(base_url: String, master_key: String): WaGeneratedKey!
    "Create/start the session so a QR can be scanned. restart: stop the engine first (a session stuck before its QR)."
    waConnect(restart: Boolean): WaConnection!
    "Stop the WhatsApp session; nothing is sent or read until it is connected again."
    waDisconnect: WaConnection!
    "Synchronous pull of latest communities/groups/contacts into the cache."
    waRefresh: WaSyncResult!
    "Start a non-blocking background extraction; poll waExtraction for progress. No lead is created by it."
    waStartExtraction(input: WaExtractionInput): WaExtraction!
    "Cancel the running extraction job."
    waCancelExtraction: WaExtraction
    "Database cleanup: drop invalid-phone records + de-duplicate leads."
    waCleanData: WaCleanResult!
    "Manually create (or upsert) a single user lead."
    waCreateUserLead(input: WaCreateUserLeadInput!): WaUserLead!
    "Edit one lead: its name, phone, place, tags, stage, notes, lists or do-not-campaign flag. Only the fields given change."
    waUpdateUserLead(id: ID!, input: WaUpdateUserLeadInput!): WaUserLead
    "Delete a single user lead."
    waDeleteUserLead(id: ID!): Boolean!
    "Bulk-delete user leads by id; returns the number removed."
    waDeleteUserLeads(ids: [ID!]!): Int!
    """
    Delete the user leads a selection covers (ticked ids, rows row_from to row_to, or every match) and
    return the number removed. expected is the number of leads that were confirmed; when the selection no
    longer holds exactly that many, nothing is deleted.
    """
    waDeleteSelectedUserLeads(selection: WaSelectionInput!, expected: Int!): Int!
    "Import user leads from an uploaded .xlsx/.csv (base64)."
    waImportUserLeads(file_base64: String!): WaImportResult!
  }
`;
