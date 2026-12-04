import gql from 'graphql-tag';

export const crmCallTypeDefs = gql`
  "One calling carrier: whether it can place calls, and how its calls behave."
  type CrmCallProviderSetup {
    provider: CallProvider!
    "Every required key of its Tech portal entry is set."
    configured: Boolean!
    "Required fields still empty, by their Tech portal field name."
    missing: [String!]!
    "Its caller-ID (Call From) number, or null when none is configured."
    from_number: String
    recording_enabled: Boolean!
    live_transcription: Boolean!
    "Mute and hold work on its portal calls (Twilio's conference bridge; Vobiz bridges directly)."
    supports_hold: Boolean!
    "Its AI calls talk in real time (streaming); otherwise they go turn by turn."
    realtime_ai: Boolean!
  }

  "Whether CRM calls can be placed right now, and from which numbers. The top-level fields describe the DEFAULT carrier (provider)."
  type CrmCallSetup {
    "The default carrier's required keys are all set."
    configured: Boolean!
    "The default carrier's required fields that are still empty, by their Tech portal field name (Twilio's when neither is set up)."
    missing: [String!]!
    "The default carrier's caller-ID (Call From) number, or null when none is configured."
    from_number: String
    "The agent phone rung for a portal call, or null when there is none."
    agent_number: String
    "CONFIG (the carrier's entry) or PROFILE (the agent's own profile phone)."
    agent_source: String
    recording_enabled: Boolean!
    live_transcription: Boolean!
    "The signed-in user may change the carrier entries in the Tech portal."
    can_configure: Boolean!
    "The carrier a call goes through when none is picked; null when neither is configured."
    provider: CallProvider
    "Every carrier, configured or not, so the caller can pick one."
    providers: [CrmCallProviderSetup!]!
  }

  "What a real-time AI call can be set to: the voices of the configured Sarvam voice model."
  type CrmAiCallOptions {
    "Real-time AI calls are available (Vobiz and Servam AI are both set up)."
    realtime_available: Boolean!
    stt_model: String!
    tts_model: String!
    "Voices the model offers; empty when its list is not known (the default voice is used)."
    voices: [String!]!
    default_voice: String!
  }

  enum CrmCallAction {
    MUTE
    UNMUTE
    HOLD
    RESUME
    END
  }

  type CrmCallControlResult {
    ok: Boolean!
    message: String!
    log_id: ID!
    status: String
    muted: Boolean!
    on_hold: Boolean!
  }

  extend type Query {
    crmCallSetup: CrmCallSetup!
    "Voices and models for a real-time AI call."
    crmAiCallOptions: CrmAiCallOptions!
    "The signed-in agent's call that is still live, to restore the call window after a reload."
    myActiveCrmCall: CommunicationLog
  }

  extend type Mutation {
    "Mute or unmute yourself, hold or resume the lead, or end the call. Only the agent who placed the call may."
    controlCrmCall(log_id: ID!, action: CrmCallAction!): CrmCallControlResult!
  }
`;
