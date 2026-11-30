import gql from 'graphql-tag';

/**
 * CRM WhatsApp, the working half: filters and lists, adding picked contacts to leads, messages,
 * bulk sends and their limits, AI tagging, and the gateway log. The connection, the caches and the
 * lead rows themselves are in whatsapp.schema.ts.
 */
export const waLeadOpsTypeDefs = gql`
  "One advanced filter rule on a lead field. last_days / older_days compare a date with today."
  input WaFilterRuleInput {
    field: String!
    "eq, ne, contains, not_contains, in, not_in, gte, lte, between, is_true, is_false, is_empty, is_not_empty, last_days, older_days"
    op: String!
    value: String
    values: [String!]
  }

  "Rules that must all match, or of which any may; up to 20 rules, plus up to 5 nested groups."
  input WaLeadFilterInput {
    "ALL or ANY"
    match: String!
    rules: [WaFilterRuleInput!]!
    groups: [WaLeadFilterGroupInput!]
  }
  input WaLeadFilterGroupInput {
    match: String!
    rules: [WaFilterRuleInput!]!
  }

  type WaFilterRule {
    field: String!
    op: String!
    value: String
    values: [String!]
  }
  type WaLeadFilterGroup {
    match: String!
    rules: [WaFilterRule!]!
  }
  type WaLeadFilter {
    match: String!
    rules: [WaFilterRule!]!
    groups: [WaLeadFilterGroup!]!
  }

  "Which rows an action covers: the ticked ids, or every row the query matches."
  input WaSelectionInput {
    ids: [ID!]
    all_matching: Boolean
    query: WaPageInput
  }

  type WaFacetValue {
    value: String!
    label: String!
    count: Int!
  }
  "What the leads hold right now, for the filter pickers."
  type WaLeadFacets {
    cities: [WaFacetValue!]!
    areas: [WaFacetValue!]!
    states: [WaFacetValue!]!
    countries: [WaFacetValue!]!
    user_types: [WaFacetValue!]!
    languages: [WaFacetValue!]!
    tags: [WaFacetValue!]!
    groups: [WaFacetValue!]!
    communities: [WaFacetValue!]!
    stages: [WaFacetValue!]!
  }
  type WaContactFacets {
    groups: [WaFacetValue!]!
    communities: [WaFacetValue!]!
    countries: [WaFacetValue!]!
  }

  type WaAddLeadsResult {
    added: Int!
    already_leads: Int!
    skipped_hidden: Int!
    skipped_invalid: Int!
  }

  input WaAddContactsInput {
    selection: WaSelectionInput!
    tags: [String!]
    list_id: ID
  }

  type WaLeadList {
    id: ID!
    name: String!
    description: String!
    "MANUAL, SMART (a saved filter) or AI"
    kind: String!
    filter: WaLeadFilter
    leads_count: Int!
    "Leads of the list a bulk send may write to."
    sendable_count: Int!
    updated_at: String
  }
  input WaLeadListInput {
    name: String!
    description: String
    kind: String
    filter: WaLeadFilterInput
  }

  input WaBulkLeadUpdateInput {
    selection: WaSelectionInput!
    add_tags: [String!]
    remove_tags: [String!]
    add_list_ids: [ID!]
    remove_list_ids: [ID!]
    stage: String
    city: String
    area: String
    state: String
    user_type: String
    do_not_campaign: Boolean
    do_not_campaign_reason: String
  }

  type WaLeadMessage {
    id: ID!
    phone: String!
    chat_jid: String!
    group_jid: String
    group_name: String
    "IN or OUT"
    direction: String!
    kind: String!
    text: String!
    media_url: String
    file_name: String
    mime_type: String
    has_media: Boolean!
    status: String!
    error: String
    sent_by_name: String
    broadcast_id: ID
    sent_at: String!
  }
  type WaLeadMessagePage {
    items: [WaLeadMessage!]!
    total: Int!
    page: Int!
    page_size: Int!
  }
  type WaMessageMedia {
    mime_type: String!
    base64: String!
  }
  input WaSendMessageInput {
    phone: String!
    "TEXT, IMAGE, VIDEO, AUDIO or DOCUMENT"
    kind: String!
    text: String
    media_url: String
    file_name: String
    mime_type: String
  }

  type WaBroadcast {
    id: ID!
    name: String!
    status: String!
    pause_reason: String
    kind: String!
    text: String!
    media_url: String
    file_name: String
    total: Int!
    sent: Int!
    failed: Int!
    skipped: Int!
    pending: Int!
    replied: Int!
    created_by_name: String!
    created_at: String
    started_at: String
    finished_at: String
    next_send_at: String
    "Days left at today's limits, rounded up."
    days_left: Int!
  }
  type WaBroadcastPage {
    items: [WaBroadcast!]!
    total: Int!
    page: Int!
    page_size: Int!
  }
  type WaBroadcastRecipient {
    id: ID!
    lead_id: ID!
    phone: String!
    name: String!
    status: String!
    reason: String
    sent_at: String
    replied_at: String
  }
  type WaBroadcastRecipientPage {
    items: [WaBroadcastRecipient!]!
    total: Int!
    page: Int!
    page_size: Int!
  }
  "Who a bulk send would reach, and who is left out and why."
  type WaBroadcastPreview {
    matched: Int!
    eligible: Int!
    do_not_campaign: Int!
    opted_out: Int!
    cooldown: Int!
    not_on_whatsapp: Int!
    blocked: Int!
    first_contacts: Int!
    per_day: Int!
    days: Int!
    warnings: [String!]!
    sample: [WaBroadcastSample!]!
  }
  type WaBroadcastSample {
    phone: String!
    name: String!
    text: String!
  }
  input WaBroadcastInput {
    name: String!
    selection: WaSelectionInput!
    kind: String!
    text: String
    media_url: String
    file_name: String
    mime_type: String
    start: Boolean
  }

  type WaSafety {
    daily_limit: Int!
    hourly_limit: Int!
    new_contacts_daily_limit: Int!
    min_gap_seconds: Int!
    max_gap_seconds: Int!
    send_from: String!
    send_until: String!
    cooldown_days: Int!
    max_consecutive_failures: Int!
    check_numbers: Boolean!
    opt_out_keywords: [String!]!
    opt_out_footer: String!
    auto_pause: Boolean!
    sync_messages: Boolean!
    sent_today: Int!
    sent_last_hour: Int!
    new_contacts_today: Int!
    consecutive_failures: Int!
    next_send_at: String
    "OK, CAUTION or STOP"
    health: String!
    "Reason codes: NOT_CONNECTED, RESTRICTED, FAILING, DAILY_LIMIT, HOURLY_LIMIT, NEW_CONTACTS_LIMIT, OUTSIDE_HOURS, NEAR_DAILY_LIMIT, OPEN_ERRORS, HIGH_OPT_OUT"
    reasons: [String!]!
  }
  input WaSafetyInput {
    daily_limit: Int!
    hourly_limit: Int!
    new_contacts_daily_limit: Int!
    min_gap_seconds: Int!
    max_gap_seconds: Int!
    send_from: String!
    send_until: String!
    cooldown_days: Int!
    max_consecutive_failures: Int!
    check_numbers: Boolean!
    opt_out_keywords: [String!]!
    opt_out_footer: String!
    auto_pause: Boolean!
    sync_messages: Boolean!
  }

  type WaAiJob {
    id: ID!
    "GROUPS or LEADS"
    mode: String!
    status: String!
    total: Int!
    processed: Int!
    tagged: Int!
    error: String
    started_at: String
    finished_at: String
  }
  input WaAiTagInput {
    "GROUPS: read group names once and let every member inherit. LEADS: read each picked lead."
    mode: String!
    selection: WaSelectionInput
  }
  type WaAiFilter {
    filter: WaLeadFilter!
    "What the filter means, in one sentence."
    explanation: String!
    matches: Int!
  }
  type WaAiGroupSuggestion {
    name: String!
    description: String!
    filter: WaLeadFilter!
    leads_count: Int!
  }
  input WaAiMessageInput {
    goal: String!
    tone: String
    language: String
    "A lead to write to personally; without it the text uses {{name}} and {{group}}."
    lead_id: ID
  }
  type WaAiMessage {
    text: String!
  }
  type WaLeadInsight {
    summary: String!
    intent: String!
    next_step: String!
    suggested_reply: String!
  }

  type WaGatewayLog {
    id: ID!
    "INFO, WARNING or ERROR"
    level: String!
    source: String!
    code: String!
    message: String!
    detail: String!
    "RECONNECT, RELINK, PAUSE_SENDING, WAIT, CHECK_NUMBER, CHECK_GATEWAY or NONE"
    action: String!
    count: Int!
    first_at: String!
    last_at: String!
    ai_advice: String
    resolved_at: String
    resolved_by_name: String
    resolved_note: String
  }
  type WaGatewayLogPage {
    items: [WaGatewayLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }
  type WaLogSummary {
    open_errors: Int!
    open_warnings: Int!
    last_error_at: String
  }

  extend type Query {
    "What the WhatsApp leads hold (cities, tags, groups…) with counts, for filter pickers."
    waLeadFacets: WaLeadFacets!
    "Groups, communities and countries of the extracted contacts, with counts."
    waContactFacets: WaContactFacets!
    "One extracted contact."
    waContact(id: ID!): WaContact
    waLeadLists: [WaLeadList!]!
    "How many leads an advanced filter matches."
    waCountLeads(query: WaPageInput): Int!
    "A person's messages with the linked account, newest first; scope DIRECT (default), GROUPS or ALL."
    waMessages(phone: String!, scope: String, page: Int, page_size: Int): WaLeadMessagePage!
    "The file of a received message, when the gateway still holds it."
    waMessageMedia(id: ID!): WaMessageMedia
    "A contact's WhatsApp profile picture link, read live; null when there is none."
    waProfilePicture(phone: String!): String
    waBroadcasts(input: WaPageInput): WaBroadcastPage!
    waBroadcast(id: ID!): WaBroadcast
    waBroadcastRecipients(id: ID!, input: WaPageInput): WaBroadcastRecipientPage!
    "Who a bulk send would reach, who is left out and why, and how long it takes at the current limits."
    waPreviewBroadcast(selection: WaSelectionInput!, text: String): WaBroadcastPreview!
    "Sending limits, today's use and the number's health."
    waSafety: WaSafety!
    "Latest AI tagging job."
    waAiJob: WaAiJob
    waGatewayLogs(input: WaPageInput): WaGatewayLogPage!
    waLogSummary: WaLogSummary!
  }

  extend type Mutation {
    "Turn the picked extracted contacts into leads. Numbers already in the leads are updated, never duplicated."
    waAddContactsToLeads(input: WaAddContactsInput!): WaAddLeadsResult!
    "Read a group's members again from WhatsApp; returns how many it has."
    waSyncGroupMembers(group_jid: String!): Int!
    "Ask WhatsApp for the numbers of contacts that hide them; returns how many were found."
    waResolveHiddenNumbers: Int!
    waSaveLeadList(id: ID, input: WaLeadListInput!): WaLeadList!
    waDeleteLeadList(id: ID!): Boolean!
    "Tags, lists, stage, place, user type or the do-not-campaign flag on many leads; returns how many changed."
    waBulkUpdateLeads(input: WaBulkLeadUpdateInput!): Int!
    "Read a person's chat from WhatsApp into the CRM; returns how many messages were new."
    waSyncMessages(phone: String!): Int!
    "Send one message from the linked WhatsApp number."
    waSendMessage(input: WaSendMessageInput!): WaLeadMessage!
    "Check whether a lead's number is on WhatsApp."
    waCheckNumber(id: ID!): WaUserLead
    "Prepare a bulk send to the selected leads; start: true begins sending within the limits."
    waCreateBroadcast(input: WaBroadcastInput!): WaBroadcast!
    "START, PAUSE, RESUME or CANCEL a bulk send."
    waSetBroadcastStatus(id: ID!, action: String!): WaBroadcast!
    "Pause every running bulk send; returns how many were paused."
    waPauseAllBroadcasts: Int!
    waSaveSafety(input: WaSafetyInput!): WaSafety!
    "Tag groups or leads with AI in the background; poll waAiJob."
    waStartAiTagging(input: WaAiTagInput!): WaAiJob!
    waCancelAiTagging: WaAiJob
    "Turn a sentence into a lead filter."
    waAiFilter(prompt: String!): WaAiFilter!
    "Suggest ready-made lead lists by place, kind of person and activity."
    waAiSuggestLists: [WaAiGroupSuggestion!]!
    waAiWriteMessage(input: WaAiMessageInput!): WaAiMessage!
    "AI's reading of one lead's messages: what they want and what to do next."
    waAiLeadInsight(id: ID!): WaLeadInsight!
    "Explain a gateway log in plain words, with the steps to fix it."
    waExplainGatewayLog(id: ID!): WaGatewayLog!
    "Mark gateway logs as handled; returns how many were open."
    waResolveGatewayLogs(ids: [ID!]!, note: String): Int!
  }
`;
