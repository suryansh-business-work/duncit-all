import gql from 'graphql-tag';

export const communicationLogTypeDefs = gql`
  enum CommsLogType {
    EMAIL
    CALL
  }

  enum CommsLogEntity {
    VENUE_LEAD
    HOST_LEAD
    ECOMM_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
  }

  enum CommsLogTranscriptStatus {
    NONE
    PENDING
    READY
    FAILED
  }

  enum CommsCallSpeaker {
    AGENT
    LEAD
  }

  enum CommsSummaryStatus {
    NONE
    PENDING
    READY
    FAILED
  }

  enum CommsCallSentiment {
    POSITIVE
    NEUTRAL
    NEGATIVE
    MIXED
  }

  "One finished utterance from the live call transcription."
  type CommsTranscriptSegment {
    seq: Int!
    speaker: CommsCallSpeaker!
    text: String!
    confidence: Float
    "ISO-8601 time Twilio heard it."
    at: String
  }

  "The AI read of a finished call."
  type CommsCallSummary {
    status: CommsSummaryStatus!
    text: String!
    key_points: [String!]!
    sentiment: CommsCallSentiment
    outcome: String!
    follow_ups: [String!]!
    "The follow-up reminder created from this call, if any."
    reminder_id: ID
    error: String!
    generated_at: String
  }

  type CommunicationLog {
    id: ID!
    type: CommsLogType!
    direction: String!
    entity_type: CommsLogEntity!
    entity_id: ID!
    provider_id: ID
    provider_name: String
    contact_name: String
    contact_value: String!
    subject: String
    body: String
    status: String!
    error_message: String
    duration_seconds: Int!
    recording_url: String
    transcript: String
    transcript_status: CommsLogTranscriptStatus!
    "Live transcription, by speaker, in the order spoken (calls only)."
    transcript_segments: [CommsTranscriptSegment!]!
    summary: CommsCallSummary!
    external_id: String
    "The Twilio caller-ID number the call was placed from."
    from_number: String
    "ISO-8601 time both people were on the line: the call clock starts here."
    answered_at: String
    "AGENT_RINGING, LEAD_RINGING or CONNECTED while a call is being placed; null on older calls."
    call_phase: String
    "What the Vobiz number an incoming call came in on is for: crm_calls, inbound_support or ai_calls; null on outgoing calls."
    call_purpose: String
    "PORTAL or AI for calls."
    mode: String
    "TWILIO or VOBIZ: the carrier that placed a portal or AI call; null for emails and calls made on a phone's own SIM."
    call_provider: String
    "REALTIME for a streamed AI call (Vobiz); null for the turn-by-turn one."
    ai_engine: String
    "The AI model the call's agent spoke with; empty = the default model."
    ai_model: String
    "What the carrier billed for the call, once its call record was read."
    cost_amount: Float
    cost_currency: String
    "Billable talk seconds the carrier counted."
    billed_seconds: Int
    "Why the call ended, in the carrier's words (e.g. NORMAL_CLEARING)."
    hangup_cause: String
    muted: Boolean!
    on_hold: Boolean!
    created_by: String
    created_at: String
    updated_at: String
  }

  input CommunicationLogFilter {
    entity_type: CommsLogEntity
    entity_id: ID
    type: CommsLogType
    status: String
    search: String
    """ ISO-8601 inclusive from-date filter. """
    from_date: String
    """ ISO-8601 exclusive to-date filter. """
    to_date: String
  }

  type CommunicationLogPage {
    items: [CommunicationLog!]!
    total: Int!
  }

  extend type Query {
    communicationLogs(
      filter: CommunicationLogFilter
      limit: Int
      offset: Int
    ): CommunicationLogPage!
    communicationLog(id: ID!): CommunicationLog
  }

  extend type Mutation {
    """
    Puts a CALL log's recording on the transcription queue (again).
    Returns the log with transcript_status flipped to PENDING; the transcript
    and its summary follow.
    """
    requestCommunicationTranscript(id: ID!): CommunicationLog!
    """
    Generates (or regenerates) the AI summary of a CALL log from its transcript:
    summary, key points, sentiment, outcome and follow-ups. A suggested
    follow-up becomes one reminder, never two.
    """
    summarizeCommunicationLog(id: ID!): CommunicationLog!
  }
`;
