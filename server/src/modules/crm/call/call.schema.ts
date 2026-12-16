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
    "The agent can talk from the CRM web or app (Vobiz is set up and its CRM calls application is pushed)."
    in_app_available: Boolean
  }

  "Where the agent talks from on a portal call."
  enum CrmTalkFrom {
    "The agent's own phone is bridged in (the carrier rings it)."
    PHONE
    "The CRM web or app's microphone and speaker: only the lead's phone rings."
    IN_APP
  }

  enum CrmVoipPlatform {
    WEB
    ANDROID
    IOS
  }

  "A short-lived Vobiz calling token for the signed-in agent's CRM web or app. Never stored by the client beyond its expiry."
  type CrmVoipToken {
    ok: Boolean!
    message: String!
    "VOBIZ_NOT_CONFIGURED, IN_APP_UNAVAILABLE or VOBIZ_REJECTED when no token was issued."
    code: String
    token: String
    "ISO time the token stops working; ask for a new one before then."
    expires_at: String
    "The SIP user the client registers as (<user id>_<auth id>)."
    identity: String
  }

  "One agent client's in-app calling state, as the client last reported it."
  type CrmVoipAgent {
    user_id: ID!
    name: String!
    email: String!
    identity: String!
    platform: CrmVoipPlatform!
    "Signed in to Vobiz, reported within the last few minutes."
    registered: Boolean!
    "The last reason it could not sign in or call."
    error: String
    last_seen_at: String!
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
    "A Vobiz calling token for talking from the CRM web or app. The signed-in agent's own; never cached."
    crmVoipToken: CrmVoipToken!
  }

  extend type Mutation {
    "The CRM web or app says whether it is signed in to Vobiz (on change and every few minutes)."
    reportCrmVoipStatus(platform: CrmVoipPlatform!, registered: Boolean!, error: String): Boolean!
    "Mute or unmute yourself, hold or resume the lead, or end the call. Only the agent who placed the call may."
    controlCrmCall(log_id: ID!, action: CrmCallAction!): CrmCallControlResult!
  }
`;
