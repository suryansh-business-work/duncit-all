import gql from 'graphql-tag';

/**
 * CRM WhatsApp, the working half: filters and lists, adding picked contacts to leads, messages,
 * bulk sends and their limits, AI tagging, and the gateway log. The connection, the caches and the
 * lead rows themselves are in whatsapp.schema.ts.
 */
export const waLeadOpsTypeDefs = gql`
  "One advanced filter rule on a lead field. last_days / older_days compare a date with today."
  input WaFilterRuleInput {
    "The lead field, one of: name, push_name, phone, country, city, area, state, user_type, language, stage, number_status, source_account, notes, ai_summary, last_message_text, tags, ai_tags, source_groups, source_group_jids, source_communities, is_business, is_my_contact, is_group_admin, is_duncit_user, do_not_campaign, has_replied, messages_sent, messages_received, group_messages, ai_confidence, imported_at, last_sent_at, last_received_at, last_message_at, opted_out_at, ai_tagged_at."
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

  "Which rows an action covers: the ticked ids, every row the query matches, or a range of its rows."
  input WaSelectionInput {
    ids: [ID!]
    all_matching: Boolean
    query: WaPageInput
    "Leads only. With row_to: rows row_from to row_to of query, counted from 1 in its sort order."
    row_from: Int
    "Leads only. The last row of the range, itself included."
    row_to: Int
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
    "The WhatsApp accounts people were extracted from, also those logged out since; value is the number."
    accounts: [WaFacetValue!]!
  }

  type WaAddLeadsResult {
    added: Int!
    already_leads: Int!
    skipped_hidden: Int!
    skipped_invalid: Int!
  }

  input WaAddContactsInput {
    "The extracted contacts to add: their ids from waContacts, or every one a query matches."
    selection: WaSelectionInput!
    "Tags put on every lead this adds or updates."
    tags: [String!]
    "A MANUAL list from waLeadLists to put them in."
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
    "One of its kind: two lists never share a name."
    name: String!
    description: String
    "MANUAL (default: people are put in one by one), SMART (a saved filter, read again every time) or AI (a saved filter AI suggested)."
    kind: String
    "The rules of a SMART or AI list, at least one; ignored for MANUAL."
    filter: WaLeadFilterInput
  }

  "Only the fields given are changed, and at least one is needed."
  input WaBulkLeadUpdateInput {
    "The leads to change: their ids from waUserLeads, or every one a query matches."
    selection: WaSelectionInput!
    add_tags: [String!]
    "Taken off the lead's own tags and off the tags AI gave it."
    remove_tags: [String!]
    "MANUAL lists only."
    add_list_ids: [ID!]
    remove_list_ids: [ID!]
    "NEW, CONTACTED, REPLIED, INTERESTED, CONVERTED or NOT_INTERESTED"
    stage: String
    city: String
    area: String
    state: String
    "Who the person is, such as Resident, Student, Host or Business; any word is accepted."
    user_type: String
    "true keeps the lead out of every campaign and bulk send. false clears the flag, never the person's own opt-out."
    do_not_campaign: Boolean
    "Why, kept with the flag."
    do_not_campaign_reason: String
  }

  type WaLeadMessage {
    id: ID!
    phone: String!
    "Number of the linked account the message is on; null on messages stored before accounts were kept."
    account_phone: String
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
    "With the country code, digits only, such as 919811112222."
    phone: String!
    "The account to send from, an id from waAccounts; left out, the one that already talks with the person."
    account_id: ID
    "TEXT, IMAGE, VIDEO, AUDIO or DOCUMENT"
    kind: String!
    "The message, or the caption of a file; needed for TEXT. {{name|there}}, {{first_name}}, {{city}}, {{area}} and {{group}} are filled in from the lead."
    text: String
    "A public https link WhatsApp downloads the file from; needed for every kind but TEXT."
    media_url: String
    file_name: String
    mime_type: String
  }

  type WaBroadcast {
    id: ID!
    name: String!
    "The account it was set to go out from; null for the first connected one."
    account_id: ID
    "Number of the account it goes out from."
    account_phone: String
    "DRAFT, RUNNING, PAUSED, DONE or CANCELLED"
    status: String!
    "Why it paused by itself; null when a person paused it."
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
    "PENDING, SENDING, SENT, FAILED or SKIPPED"
    status: String!
    "Why it was left out (OPTED_OUT, DO_NOT_CAMPAIGN, COOLDOWN, NOT_ON_WHATSAPP, LEAD_DELETED) or why it failed."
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
    "The account to send from, an id from waAccounts; left out, the first connected one."
    account_id: ID
    "The leads to write to: their ids from waUserLeads, or every one a query matches. Opted-out, flagged and recently messaged people are left out."
    selection: WaSelectionInput!
    "TEXT, IMAGE, VIDEO, AUDIO or DOCUMENT"
    kind: String!
    "The message, or the caption of a file; needed for TEXT. {{name|there}}, {{first_name}}, {{city}}, {{area}} and {{group}} are filled in per person."
    text: String
    "A public https link WhatsApp downloads the file from; needed for every kind but TEXT."
    media_url: String
    file_name: String
    mime_type: String
    "true starts sending at once, within the limits; otherwise it waits as a DRAFT."
    start: Boolean
  }

  "The limits count for each linked account by itself; usage and health are of the account named here."
  type WaSafety {
    account_id: ID!
    account_phone: String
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
  "Every field is needed: read waSafety first and send back what should stay. The server refuses limits past its own ceilings."
  input WaSafetyInput {
    "Messages sent from the linked number in a day."
    daily_limit: Int!
    "Messages sent in any hour."
    hourly_limit: Int!
    "People written to for the first time in a day; never more than daily_limit, 0 for none."
    new_contacts_daily_limit: Int!
    "Shortest wait between two bulk messages."
    min_gap_seconds: Int!
    "Longest wait; never shorter than min_gap_seconds. Each wait is picked at random between the two."
    max_gap_seconds: Int!
    "HH:mm on the app's clock: bulk sends start no earlier."
    send_from: String!
    "HH:mm on the app's clock, after send_from: bulk sends stop then."
    send_until: String!
    "Days before a bulk send may write to the same person again."
    cooldown_days: Int!
    "Failures in a row after which a bulk send pauses itself."
    max_consecutive_failures: Int!
    "Ask WhatsApp whether a number exists before the first message to it."
    check_numbers: Boolean!
    "A short reply that is, or starts with, one of these opts the person out; at least one is kept."
    opt_out_keywords: [String!]!
    "The line added under every bulk message; empty for none."
    opt_out_footer: String!
    "Pause a bulk send by itself when the account is restricted, disconnected or keeps failing."
    auto_pause: Boolean!
    "Read new messages into the CRM every minute."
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
    "The leads to read; needed for LEADS, ignored for GROUPS."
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
    "What the message is for, in a sentence."
    goal: String!
    "Such as friendly (default) or formal."
    tone: String
    "English unless given, such as Hindi or Hinglish."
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
    "The account it is about; null for the first one, or the gateway itself."
    account_id: ID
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
    "Groups, communities, countries and accounts of the extracted contacts, with counts."
    waContactFacets(
      "Only what this linked account knows, by its number."
      account: String
    ): WaContactFacets!
    "One extracted contact."
    waContact(id: ID!): WaContact
    "Every lead list, with how many leads it holds and how many of them a bulk send may write to."
    waLeadLists: [WaLeadList!]!
    "How many leads an advanced filter matches."
    waCountLeads(query: WaPageInput): Int!
    "A person's messages with the linked account, newest first; scope DIRECT (default), GROUPS or ALL. Pass a group's id (…@g.us) as phone for that whole group's stored messages, every sender (scope is then ignored); openwa_chat_history reads any chat live."
    waMessages(phone: String!, scope: String, page: Int, page_size: Int): WaLeadMessagePage!
    "The file of a received message, when the gateway still holds it."
    waMessageMedia(id: ID!): WaMessageMedia
    "A contact's WhatsApp profile picture link, read live; null when there is none."
    waProfilePicture(phone: String!): String
    "Bulk sends, newest first, with what each sent, failed and skipped."
    waBroadcasts(input: WaPageInput): WaBroadcastPage!
    "One bulk send."
    waBroadcast(id: ID!): WaBroadcast
    "The people of one bulk send, with what happened to each."
    waBroadcastRecipients(id: ID!, input: WaPageInput): WaBroadcastRecipientPage!
    "Who a bulk send would reach, who is left out and why, and how long it takes at the current limits."
    waPreviewBroadcast(
      selection: WaSelectionInput!
      text: String
      "The account it would go out from, an id from waAccounts; left out, the first connected one."
      account_id: ID
    ): WaBroadcastPreview!
    "Sending limits, today's use and the number's health."
    waSafety(
      "An account's id from waAccounts; left out, the first connected one."
      account_id: ID
    ): WaSafety!
    "Latest AI tagging job."
    waAiJob: WaAiJob
    "What went wrong on the gateway, the session and the sends, with what to do about each; the is_open filter picks those not handled yet."
    waGatewayLogs(input: WaPageInput): WaGatewayLogPage!
    "How many gateway errors and warnings are still open."
    waLogSummary: WaLogSummary!
  }

  extend type Mutation {
    "Turn the picked extracted contacts into leads. Numbers already in the leads are updated, never duplicated."
    waAddContactsToLeads(input: WaAddContactsInput!): WaAddLeadsResult!
    "Read a group's members again from WhatsApp; returns how many it has."
    waSyncGroupMembers(group_jid: String!): Int!
    "Ask WhatsApp for the numbers of contacts that hide them; returns how many were found."
    waResolveHiddenNumbers: Int!
    "Create a lead list, or change the one with this id."
    waSaveLeadList(id: ID, input: WaLeadListInput!): WaLeadList!
    "Delete a lead list; its leads stay."
    waDeleteLeadList(id: ID!): Boolean!
    "Tags, lists, stage, place, user type or the do-not-campaign flag on many leads; returns how many changed."
    waBulkUpdateLeads(input: WaBulkLeadUpdateInput!): Int!
    "Read a person's chat (by number), or a group's (by its …@g.us id), from WhatsApp into the CRM; returns how many messages were new."
    waSyncMessages(phone: String!): Int!
    "Send one message from the linked WhatsApp number to a person, now. Refused for someone who opted out and past the daily limit."
    waSendMessage(input: WaSendMessageInput!): WaLeadMessage!
    "Check whether a lead's number is on WhatsApp."
    waCheckNumber(id: ID!): WaUserLead
    "Prepare a bulk send to the selected leads; start: true begins sending within the limits."
    waCreateBroadcast(input: WaBroadcastInput!): WaBroadcast!
    "Start, pause, resume or cancel a bulk send. START and RESUME send real messages."
    waSetBroadcastStatus(
      id: ID!
      "START a DRAFT, PAUSE a RUNNING one, RESUME a PAUSED one, or CANCEL."
      action: String!
    ): WaBroadcast!
    "Pause every running bulk send; returns how many were paused."
    waPauseAllBroadcasts: Int!
    "Save the sending limits that protect the linked number."
    waSaveSafety(input: WaSafetyInput!): WaSafety!
    "Tag groups or leads with AI in the background; poll waAiJob."
    waStartAiTagging(input: WaAiTagInput!): WaAiJob!
    "Stop the AI tagging that is running; what it already read stays."
    waCancelAiTagging: WaAiJob
    "Turn a sentence into a lead filter."
    waAiFilter(prompt: String!): WaAiFilter!
    "Suggest ready-made lead lists by place, kind of person and activity."
    waAiSuggestLists: [WaAiGroupSuggestion!]!
    "Write a message with AI, for one lead or with placeholders for many. Nothing is sent."
    waAiWriteMessage(input: WaAiMessageInput!): WaAiMessage!
    "AI's reading of one lead's messages: what they want and what to do next."
    waAiLeadInsight(id: ID!): WaLeadInsight!
    "Explain a gateway log in plain words, with the steps to fix it."
    waExplainGatewayLog(id: ID!): WaGatewayLog!
    "Mark gateway logs as handled; returns how many were open."
    waResolveGatewayLogs(ids: [ID!]!, note: String): Int!
  }
`;
