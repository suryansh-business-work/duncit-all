import gql from 'graphql-tag';

/** WhatsApp bots: the Agents portal's numbers, sessions, logs and controls. The bots themselves are AutomationFlows. */
export const whatsappBotTypeDefs = gql`
  type WhatsappBotOnNumber {
    id: ID!
    name: String!
    status: AutomationFlowStatus!
    test_mode: Boolean!
  }

  "A number a provider's bots can run on, with the bots switched on for it. Never a key."
  type WhatsappBotNumber {
    key: ID!
    provider: WhatsappBotProvider!
    label: String!
    phone: String!
    "OpenWA: CONNECTED, QR_READY, DISCONNECTED… AiSensy: READY or NEEDS_KEYS."
    status: String!
    ready: Boolean!
    engine: String!
    "AiSensy: where this number's incoming-message webhook must point; add ?secret= with the webhook secret by hand."
    webhook_url: String!
    bots: [WhatsappBotOnNumber!]!
  }

  type WhatsappBotNumbers {
    provider: WhatsappBotProvider!
    numbers: [WhatsappBotNumber!]!
    "OpenWA: whether gateway events reach the server. Off means no bot hears anything."
    events_enabled: Boolean!
    "AiSensy: whether the webhook secret is set. Unset means every incoming message is refused."
    webhook_secret_set: Boolean!
  }

  "An AiSensy number. Keys are never returned, only whether each is set."
  type AisensyNumber {
    key: ID!
    label: String!
    phone: String!
    project_id: String!
    has_api_key: Boolean!
    has_project_key: Boolean!
    "The Tech-portal number: edited in Tech › Environment, never here."
    is_default: Boolean!
    updated_at: String
  }

  "What AiSensy says the number is."
  type AisensyNumberCheck {
    key: ID!
    phone: String!
    name: String!
    quality: String!
    tier: String!
    status: String!
    balance: Float!
    currency: String!
  }

  "One thing a bot did or decided: a message routed or ignored (and why), a reply sent or refused, a takeover."
  type WhatsappBotEvent {
    id: ID!
    provider: WhatsappBotProvider!
    account_key: String!
    contact_key: String!
    "ROUTED, IGNORED, SENT, SEND_FAILED, TAKEOVER or RELEASED."
    type: String!
    reason: String!
    flow_id: String!
    flow_name: String!
    run_id: String!
    text: String!
    detail: String!
    created_at: String!
  }

  type WhatsappBotEventPage {
    rows: [WhatsappBotEvent!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One person talking with one bot on one number. The transcript is automationRun(id)."
  type WhatsappBotSession {
    id: ID!
    flow_id: ID!
    flow_name: String!
    account_key: String!
    mode: AutomationRunMode!
    status: AutomationRunStatus!
    contact_name: String!
    contact_phone: String!
    message_count: Int!
    last_message: String!
    last_direction: String!
    started_at: String
    updated_at: String
    finished_at: String
  }

  type WhatsappBotSessionPage {
    rows: [WhatsappBotSession!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One MCP call to a tool that builds, runs or connects WhatsApp bots. Arguments are redacted."
  type WhatsappBotMcpCall {
    id: ID!
    tool: String!
    status: String!
    risk: String!
    endpoint: String!
    client_name: String!
    user_email: String!
    reason: String!
    args_preview: String!
    error_message: String!
    duration_ms: Int!
    created_at: String!
  }

  type WhatsappBotMcpCallPage {
    rows: [WhatsappBotMcpCall!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input SaveAisensyNumberInput {
    "Absent adds a number; present edits it."
    key: ID
    label: String!
    "Country code + digits."
    phone: String
    "The 24-character id from the AiSensy dashboard URL."
    project_id: String
    "Blank keeps the stored key. Only a person may set it — refused over MCP."
    project_api_key: String
    "Blank keeps the stored key. Only a person may set it — refused over MCP."
    api_key: String
  }

  extend type Query {
    "A provider's numbers and the bots on each."
    whatsappBotNumbers(provider: WhatsappBotProvider!): WhatsappBotNumbers!
    "Every AiSensy number: the Tech-portal one first."
    aisensyNumbers: [AisensyNumber!]!
    "A provider's bot log, newest first."
    whatsappBotEventsTable(provider: WhatsappBotProvider!, query: TableQueryInput): WhatsappBotEventPage!
    "A provider's sessions (one per person per bot), newest first."
    whatsappBotSessionsTable(provider: WhatsappBotProvider!, query: TableQueryInput): WhatsappBotSessionPage!
    "MCP calls to the tools that build, run or connect WhatsApp bots."
    whatsappBotMcpCallsTable(query: TableQueryInput): WhatsappBotMcpCallPage!
  }

  extend type Mutation {
    "Add or edit an AiSensy number. Keys are set by a person in the Agents portal only."
    saveAisensyNumber(input: SaveAisensyNumberInput!): AisensyNumber!
    "Remove an added AiSensy number. Bots on it stop answering there."
    removeAisensyNumber(key: ID!): Boolean!
    "Ask AiSensy for the number's phone, name, quality and tier."
    checkAisensyNumber(key: ID!): AisensyNumberCheck!
    "Switch a bot on for exactly these numbers. An ACTIVE bot left with none is paused."
    setWhatsappBotNumbers(flow_id: ID!, numbers: [String!]!): AutomationFlow!
    "Keep every bot quiet with one person at one number for some hours. Answers when the pause ends."
    pauseWhatsappBotChat(provider: WhatsappBotProvider!, account_key: String!, contact: String!, hours: Int!, reason: String): String!
    "Hand a chat back to the bots now."
    releaseWhatsappBotChat(provider: WhatsappBotProvider!, account_key: String!, contact: String!): Boolean!
  }
`;
