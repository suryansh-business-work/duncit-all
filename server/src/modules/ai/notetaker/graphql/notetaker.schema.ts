/**
 * Duncit Meeting Notetaker: one engine behind the AI, CRM, Onboarding and
 * Employee consoles (each sees only its own meetings) and the Tech console
 * (the worker, the switches and the limits). A bot joins a Google Meet signed
 * in as the notetaker's Google account, records only after it is in the call, and
 * the self-hosted Whisper plus the AI notes prompt turn the audio into notes.
 */
export const notetakerTypeDefs = /* GraphQL */ `
  "Which console a meeting belongs to. Each console sees only its own."
  enum NotetakerSource {
    AI
    CRM
    ONBOARDING
    EMPLOYEE
  }

  "Where a meeting is. RECORDING starts only after the host admitted the bot."
  enum NotetakerStatus {
    SCHEDULED
    QUEUED
    JOINING
    WAITING_ADMISSION
    RECORDING
    PROCESSING
    COMPLETED
    FAILED
    CANCELLED
  }

  "The tabs of a meeting list: UPCOMING = scheduled or queued, LIVE = joining, waiting or recording, COMPLETED = processing or done, FAILED = failed or cancelled."
  enum NotetakerBucket {
    UPCOMING
    LIVE
    COMPLETED
    FAILED
  }

  "What a meeting is about, when it is about one record."
  enum NotetakerLinkKind {
    CRM_LEAD
    ONBOARDING_MEETING
  }

  "Where the AI notes are."
  enum NotetakerNotesStatus {
    NONE
    GENERATING
    READY
    FAILED
  }

  enum NotetakerExportFormat {
    MARKDOWN
    TEXT
  }

  type NotetakerLink {
    kind: NotetakerLinkKind!
    "For CRM_LEAD the CrmEntityType (VENUE, HOST, ECOMM, PROSPECT…); empty for ONBOARDING_MEETING."
    entity_type: String!
    entity_id: ID!
    "The record's name when the meeting was linked."
    label: String!
  }

  type NotetakerActionItem {
    text: String!
    "Empty unless somebody in the meeting said who."
    owner: String!
    "Empty unless somebody in the meeting said when."
    due: String!
    done: Boolean!
  }

  "Structured notes. Every list is empty when nobody said such a thing; nothing is invented."
  type NotetakerNotes {
    summary: String!
    decisions: [String!]!
    action_items: [NotetakerActionItem!]!
    blockers: [String!]!
    requirements: [String!]!
    objections: [String!]!
    commitments: [String!]!
    follow_ups: [String!]!
    "Employee standups: work people said they finished."
    completed_work: [String!]!
    "Employee standups: measurable outputs people stated."
    outputs: [String!]!
  }

  type NotetakerEvent {
    at: String!
    "SCHEDULED, CONSENT, JOIN, ADMITTED, LEFT, STOPPED, FAILED, ALERTED, SHARED, CALENDAR_UPDATED, RECORDING_PLAYED, RECORDING_DOWNLOADED, RETRIED, NOTES_EDITED, REVIEWED, SAVED_TO_CRM, CANCELLED…"
    action: String!
    "The person's name, or 'system'."
    by: String!
    note: String!
  }

  type NotetakerMeeting {
    id: ID!
    source: NotetakerSource!
    title: String!
    meeting_url: String!
    "The console's name for the bot, used in its consent message. Meet shows the signed-in Google account's own name."
    bot_name: String!
    status: NotetakerStatus!
    "Why it failed, in plain words. Empty unless FAILED."
    failure_reason: String!
    auto_join: Boolean!
    scheduled_at: String
    started_at: String
    admitted_at: String
    ended_at: String
    "Seconds the bot recorded."
    duration_seconds: Int
    "People in the call the last time the bot looked, itself not counted. Null when Meet did not show it."
    participants: Int
    "mixed (auto detect, phrase by phrase), auto (one language for the whole recording) or a language code."
    language: String!
    link: NotetakerLink
    owner_id: ID!
    owner_name: String!
    "Who confirmed the people in the meeting know it is recorded."
    consent_confirmed_by: String!
    consent_confirmed_at: String
    notes: NotetakerNotes
    notes_status: NotetakerNotesStatus!
    notes_error: String!
    reviewed_by: String!
    reviewed_at: String
    "The CRM activity the reviewed notes were saved as."
    crm_activity_id: String!
    segments_total: Int!
    segments_done: Int!
    transcript_ready: Boolean!
    "Audio is still stored and can be played or downloaded (openNotetakerRecording)."
    has_recording: Boolean!
    calendar_event_id: String!
    created_at: String!
    events: [NotetakerEvent!]!
  }

  type NotetakerMeetingPage {
    rows: [NotetakerMeeting!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type NotetakerTranscriptLine {
    start_ms: Int!
    end_ms: Int!
    "Empty when the speaker is not known; never guessed."
    speaker: String!
    text: String!
  }

  "What a console may do right now."
  type NotetakerAvailability {
    "The Notetaker switch in Tech and this console's switch are both on, and the meeting worker is set up and answering."
    enabled: Boolean!
    "Why not, in plain words, when it is off or the worker is not ready."
    reason: String!
    bot_name: String!
    calendar_connected: Boolean!
    calendar_email: String!
    calendar_auto_join: Boolean!
    "Whether the caller sees everyone's meetings in this console or only their own (and their team's)."
    sees_all: Boolean!
  }

  enum NotetakerDeliveryChannel { EMAIL SLACK WHATSAPP }
  enum NotetakerDeliveryContent { MOM SUMMARY ACTION_ITEMS DECISIONS FOLLOW_UPS }
  enum NotetakerDeliveryTrigger { AFTER_REVIEW AFTER_NOTES }
  enum NotetakerDeliverySchedule { NOW DELAY AT_TIME }
  enum NotetakerDeliveryStatus { PENDING SENDING SENT FAILED SKIPPED CANCELLED }

  "A standing instruction of a console: send this much of a meeting's notes to these people, on this channel, at this moment. The transcript is never sent."
  type NotetakerDeliveryRule {
    id: String!
    label: String!
    enabled: Boolean!
    channel: NotetakerDeliveryChannel!
    content: NotetakerDeliveryContent!
    "Email addresses, Slack channels (id or #name) or WhatsApp numbers (country code first, digits only), by channel."
    targets: [String!]!
    "Email only: the person who owns the meeting is a recipient too."
    include_owner: Boolean!
    trigger: NotetakerDeliveryTrigger!
    schedule: NotetakerDeliverySchedule!
    delay_minutes: Int!
    "HH:mm in the app's time zone, for schedule AT_TIME."
    at_time: String!
    "WhatsApp only: the approved template (campaign) of the Communications portal."
    whatsapp_campaign: String!
  }

  type NotetakerSourceSetting {
    source: NotetakerSource!
    enabled: Boolean!
    bot_name: String!
    "What this console's meetings are spoken in (auto, mixed or a language code); blank follows the engine default."
    language: String!
    "The language of the notes: same (as spoken), en, hi or hinglish."
    notes_language: String!
    "What the bot says in the call's chat; blank follows the engine message."
    consent_message: String!
    "The sections the minutes of meeting hold."
    mom_sections: [String!]!
    deliveries: [NotetakerDeliveryRule!]!
  }

  "One message a rule sends for one meeting to one recipient, and how it went."
  type NotetakerDelivery {
    id: ID!
    meeting_id: ID!
    source: NotetakerSource!
    rule_id: String!
    rule_label: String!
    channel: NotetakerDeliveryChannel!
    content: NotetakerDeliveryContent!
    target: String!
    run_at: String!
    status: NotetakerDeliveryStatus!
    attempts: Int!
    error: String!
    sent_at: String
  }

  type NotetakerSettings {
    enabled: Boolean!
    sources: [NotetakerSourceSetting!]!
    max_concurrent: Int!
    max_minutes: Int!
    segment_seconds: Int!
    "People came and left: alone this long and the bot leaves."
    alone_minutes: Int!
    "Nobody ever came: the bot waits this long from the meeting time."
    no_show_minutes: Int!
    "Not let in: the bot waits this long from the meeting time."
    admission_minutes: Int!
    "The bot leaves after this much silence; 0 turns the rule off."
    silence_minutes: Int!
    "How long before leaving for silence the bot says so in the chat; 0 says nothing."
    silence_warning_minutes: Int!
    silence_message: String!
    "Who is emailed when the bot's Google sign-in is gone; empty means every Super Admin."
    alert_email: String!
    "Audio is deleted this many hours after the meeting ended (0 = at once)."
    audio_retention_hours: Int!
    "Transcripts and notes are deleted after this many days (0 = kept)."
    transcript_retention_days: Int!
    pause_cpu_percent: Int!
    pause_memory_percent: Int!
    min_free_disk_gb: Int!
    max_queue: Int!
    default_language: String!
    "The chat line the bot posts once admitted, so everyone knows it records."
    consent_message: String!
    updated_at: String
  }

  input NotetakerDeliveryRuleInput {
    id: String!
    label: String!
    enabled: Boolean!
    channel: NotetakerDeliveryChannel!
    content: NotetakerDeliveryContent!
    targets: [String!]!
    include_owner: Boolean!
    trigger: NotetakerDeliveryTrigger!
    schedule: NotetakerDeliverySchedule!
    delay_minutes: Int!
    at_time: String!
    whatsapp_campaign: String!
  }

  "The deeper settings are optional: a client that does not send them leaves what is saved as it is."
  input NotetakerSourceSettingInput {
    source: NotetakerSource!
    enabled: Boolean!
    bot_name: String!
    language: String
    notes_language: String
    consent_message: String
    mom_sections: [String!]
    deliveries: [NotetakerDeliveryRuleInput!]
  }

  input NotetakerSettingsInput {
    enabled: Boolean!
    sources: [NotetakerSourceSettingInput!]!
    max_concurrent: Int!
    max_minutes: Int!
    segment_seconds: Int!
    alone_minutes: Int!
    "The six below are optional: a client that does not send them leaves what is saved as it is."
    no_show_minutes: Int
    admission_minutes: Int
    silence_minutes: Int
    silence_warning_minutes: Int
    silence_message: String
    alert_email: String
    audio_retention_hours: Int!
    transcript_retention_days: Int!
    pause_cpu_percent: Int!
    pause_memory_percent: Int!
    min_free_disk_gb: Int!
    max_queue: Int!
    default_language: String!
    consent_message: String!
  }

  type NotetakerQueueCount {
    status: NotetakerStatus!
    count: Int!
  }

  "The Tech console's view of the engine."
  type NotetakerHealth {
    worker_configured: Boolean!
    worker_reachable: Boolean!
    worker_error: String!
    "The bot's Google sign-in: SIGNED_IN, LOGIN_REQUIRED, VERIFICATION_REQUIRED or UNKNOWN."
    login_state: String!
    login_checked_at: String
    worker_active: Int!
    worker_max: Int!
    worker_cpu_percent: Float
    worker_memory_percent: Float
    worker_disk_free_gb: Float
    host_cpu_percent: Float!
    host_memory_percent: Float!
    host_disk_free_gb: Float!
    "New joins wait while this is true."
    paused: Boolean!
    pause_reason: String!
    queue: [NotetakerQueueCount!]!
    meetings_today: Int!
    failed_today: Int!
    "AI notes spend today, in USD, from the OpenAI usage log (task notetaker.notes)."
    ai_cost_today_usd: Float!
    checked_at: String!
  }

  "A link to a meeting's recording. It works for a few hours, then a new one is needed."
  type NotetakerRecordingLink {
    url: String!
    expires_at: String!
  }

  input NotetakerScheduleInput {
    source: NotetakerSource!
    title: String!
    "A Google Meet link: https://meet.google.com/abc-defg-hij"
    meeting_url: String!
    "ISO 8601. Left out or in the past: join now."
    scheduled_at: String
    "Join on its own at scheduled_at. Off = it waits for Join now."
    auto_join: Boolean
    "auto, mixed, hi or en. Left out: the Tech default."
    language: String
    link_kind: NotetakerLinkKind
    "CRM_LEAD: the CrmEntityType."
    link_entity_type: String
    link_entity_id: ID
    "Must be true: the person confirms everyone in the meeting is told it is recorded."
    consent_confirmed: Boolean!
  }

  input NotetakerActionItemInput {
    text: String!
    owner: String!
    due: String!
    done: Boolean!
  }

  input NotetakerNotesInput {
    summary: String!
    decisions: [String!]!
    action_items: [NotetakerActionItemInput!]!
    blockers: [String!]!
    requirements: [String!]!
    objections: [String!]!
    commitments: [String!]!
    follow_ups: [String!]!
    completed_work: [String!]!
    outputs: [String!]!
  }

  extend type Query {
    """
    One console's meetings, newest first. Searches title, link label and owner. Sorts by created_at, scheduled_at,
    title, status or duration_seconds. The caller sees every meeting of the console only as its manager; otherwise
    their own (and, in Employee, their direct reports').
    """
    notetakerMeetingsTable(source: NotetakerSource!, bucket: NotetakerBucket, link_entity_id: ID, query: TableQueryInput): NotetakerMeetingPage!
    "One meeting with its status, link, notes, action items and activity. Only its owner, the console's managers and (Employee) supervisors may read it."
    notetakerMeeting(id: ID!): NotetakerMeeting!
    "The transcript, lines in order. search keeps only the lines that contain it (any case)."
    notetakerTranscript(id: ID!, search: String): [NotetakerTranscriptLine!]!
    "Notes, action items and transcript as one document."
    notetakerExport(id: ID!, format: NotetakerExportFormat!): String!
    "Whether the bot can be sent from this console now (switched on, worker reachable, queue not full), why not when it cannot, and the caller's calendar connection."
    notetakerAvailability(source: NotetakerSource!): NotetakerAvailability!
    "What the console's rules sent (or will send) for one meeting. Whoever may read the meeting may read this."
    notetakerDeliveries(meeting_id: ID!): [NotetakerDelivery!]!
    "Tech/Super admin only."
    notetakerSettings: NotetakerSettings!
    "Tech/Super admin only."
    notetakerHealth: NotetakerHealth!
  }

  extend type Mutation {
    "Schedule the bot (or send it now when scheduled_at is left out). consent_confirmed must be true."
    scheduleNotetakerMeeting(input: NotetakerScheduleInput!): NotetakerMeeting!
    "Send the bot now to a scheduled meeting."
    joinNotetakerNow(id: ID!): NotetakerMeeting!
    "Make the bot leave; what it recorded is transcribed."
    stopNotetakerMeeting(id: ID!): NotetakerMeeting!
    "Cancel a meeting the bot has not joined."
    cancelNotetakerMeeting(id: ID!): NotetakerMeeting!
    "Try a failed meeting again: a failed join joins again, failed notes are made again."
    retryNotetakerMeeting(id: ID!): NotetakerMeeting!
    "Write the AI notes again from the finished transcript, replacing the current ones."
    regenerateNotetakerNotes(id: ID!): NotetakerMeeting!
    "Correct the notes by hand: summary, decisions, action items (with done), blockers and follow-ups."
    updateNotetakerNotes(id: ID!, notes: NotetakerNotesInput!): NotetakerMeeting!
    "Mark the notes reviewed. save_to_crm (CRM meetings linked to a lead) adds them to the lead's activity log."
    reviewNotetakerNotes(id: ID!, save_to_crm: Boolean!): NotetakerMeeting!
    "Send one message again now (it failed, was cancelled or skipped, or was sent). Only whoever may change the meeting."
    retryNotetakerDelivery(id: ID!): NotetakerDelivery!
    "Stop a message that is still waiting for its time. Only whoever may change the meeting."
    cancelNotetakerDelivery(id: ID!): NotetakerDelivery!
    "A signed link that plays (or downloads) the whole recording as one file. Only whoever may read the meeting; every link is written on it."
    openNotetakerRecording(id: ID!, download: Boolean!): NotetakerRecordingLink!
    "Delete the meeting with its audio, transcript and notes."
    deleteNotetakerMeeting(id: ID!): Boolean!
    "The Google consent link that lets the bot read the caller's calendar (read only)."
    connectNotetakerCalendar(source: NotetakerSource!): String!
    "Disconnect the caller's Google Calendar: the access is revoked at Google and auto-join stops in every console."
    disconnectNotetakerCalendar: Boolean!
    "Send the bot on its own to the caller's calendar meetings that have a Meet link, in this console."
    setNotetakerCalendarAutoJoin(source: NotetakerSource!, enabled: Boolean!): NotetakerAvailability!
    "Read the caller's calendar now. Returns how many meetings were added."
    syncNotetakerCalendar(source: NotetakerSource!): Int!
    "Tech/Super admin only."
    updateNotetakerSettings(input: NotetakerSettingsInput!): NotetakerSettings!
  }
`;
