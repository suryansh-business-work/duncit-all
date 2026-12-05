import gql from 'graphql-tag';

export const waLeadsTypeDefs = gql`
  enum WaStatus {
    DISCONNECTED
    CONNECTING
    CONNECTED
    ERROR
  }

  "One linked WhatsApp account and its live session status. The server keeps the gateway's address and key."
  type WaConnection {
    "For account_id arguments; the first account's id is default."
    id: ID!
    base_url: String! @deprecated(reason: "The server finds the gateway by itself.")
    session_id: String!
    has_api_key: Boolean! @deprecated(reason: "The server mints and keeps the gateway key by itself.")
    status: WaStatus!
    "The linked number, with its country code; null while nothing is linked."
    phone: String
    "The WhatsApp profile name of the linked account."
    name: String
    "A number is linked, whether it is connected right now or not."
    is_linked: Boolean!
    last_error: String
    connected_at: String
    "The WhatsApp engine the account is linked on: whatsapp-web.js or baileys (waEngines)."
    engine: String!
  }

  "A WhatsApp engine an account can be linked on, and whether this server runs a gateway for it."
  type WaEngineOption {
    "whatsapp-web.js or baileys: the value waAddAccount takes."
    id: String!
    available: Boolean!
    "What only this engine can do here, as OpenWA operation ids (openwa_capabilities)."
    only_ops: [String!]!
  }

  type WaQr {
    qr_code: String
    status: WaStatus!
  }

  "Result of generating a fresh gateway API key. The key stays on the server; api_key is masked."
  type WaGeneratedKey {
    api_key: String! @deprecated(reason: "The server keeps the key; this is masked.")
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
    "Only what this linked account knows, by its number (a value of waContactFacets accounts): waContacts, waGroups and waCommunities; on waUserLeads, the account that found the lead."
    account: String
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
    "Numbers of the linked accounts that can see it."
    accounts: [String!]!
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
    "One of the linked accounts is an admin."
    is_admin: Boolean!
    "Numbers of the linked accounts that are in it."
    accounts: [String!]!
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
    "Number of the account that found this person first."
    source_account: String
    "Numbers of every linked account that knows this person."
    accounts: [String!]!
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
    "The account it reads; null reads every connected one."
    account_id: ID
    "Number of the account being read now."
    account_phone: String
    accounts_total: Int!
    accounts_done: Int!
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
    "The account to read, an id from waAccounts; left out, every connected one."
    account_id: ID
  }

  extend type Query {
    "Every linked WhatsApp account, the first one first; refresh asks the gateway about each before answering."
    waAccounts(refresh: Boolean): [WaConnection!]!
    "The WhatsApp engines an account can be linked on (waAddAccount engine)."
    waEngines: [WaEngineOption!]!
    "An account's last-known status (no network call)."
    waConnection(
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): WaConnection!
    "Refreshes an account's session status from the gateway, then returns it."
    waStatus(
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): WaConnection!
    "Current QR data URL to scan + session status."
    waQr(
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): WaQr!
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
    waSaveConfig(input: WaConfigInput!): WaConnection! @deprecated(reason: "The server finds the gateway and keeps its key by itself.")
    """
    Mint a dedicated gateway API key and save it. Both arguments are optional: with no
    master_key the server's own gateway master key is used, so nobody copies a key by hand.
    """
    waGenerateApiKey(base_url: String, master_key: String): WaGeneratedKey!
      @deprecated(reason: "The server mints and keeps the gateway key by itself.")
    "Start linking one more WhatsApp account; read its QR with waQr, or ask for a code with waPairingCode. Refused once the most accounts are linked."
    waAddAccount(
      "whatsapp-web.js (left out) or baileys, from waEngines. Baileys creates groups and runs catalogs, labels and call rejection; the same number can be linked on both."
      engine: String
    ): WaConnection!
    "Create/start an account's session so a QR can be scanned. restart: stop the engine first (a session stuck before its QR)."
    waConnect(
      restart: Boolean
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): WaConnection!
    "A code to type on the phone (WhatsApp, Linked devices, Link with phone number) instead of scanning the QR of an account being linked."
    waPairingCode(
      "The number to link, with its country code, digits only."
      phone: String!
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): String!
    "Stop an account's session; nothing is sent or read with it until it is connected again. The number stays linked."
    waDisconnect(
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): WaConnection!
    "Log an account out of WhatsApp: the number is unlinked and its bulk sends pause. What was extracted stays."
    waLogout(
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): WaConnection!
    "Give up linking an account nobody scanned yet. Refused for a linked account."
    waCancelLinking(
      "An account's id from waAccounts; left out, the first one."
      account_id: ID
    ): Boolean!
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
