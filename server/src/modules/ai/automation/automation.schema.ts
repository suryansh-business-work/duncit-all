import gql from 'graphql-tag';

export const automationTypeDefs = gql`
  enum AutomationChannel {
    WHATSAPP
    EMAIL
  }

  "The WhatsApp provider a bot answers through: AiSensy (templates and session text) or OpenWA (a number linked by QR)."
  enum WhatsappBotProvider {
    AISENSY
    OPENWA
  }

  enum AutomationFlowStatus {
    DRAFT
    ACTIVE
    PAUSED
  }

  enum AutomationRunMode {
    LIVE
    TEST
  }

  enum AutomationRunStatus {
    RUNNING
    WAITING_REPLY
    WAITING_DELAY
    COMPLETED
    FAILED
    CANCELLED
  }

  "One step on the canvas. data is the step kind's own settings, as JSON."
  type AutomationNode {
    id: ID!
    kind: String!
    x: Float!
    y: Float!
    data: String!
  }

  "One arrow. source_handle is the exit it leaves by — next for a single-exit step."
  type AutomationEdge {
    id: ID!
    source: ID!
    source_handle: String!
    target: ID!
  }

  "Something that stops the flow from running, tied to the step it is on when it is."
  type AutomationIssue {
    node_id: ID
    message: String!
  }

  """
  A flow the AI portal drew. The graph is stored as drawn; the server walks it
  when the trigger fires. issues is computed on every read, so the builder
  always shows what still has to be fixed before the flow can be activated.
  """
  type AutomationFlow {
    id: ID!
    name: String!
    description: String!
    channel: AutomationChannel!
    "WhatsApp only: the provider the bot answers through. A bot saved before providers existed is AISENSY."
    provider: WhatsappBotProvider
    "WhatsApp only: the numbers the bot answers on (OpenWA account ids or AiSensy number keys). Empty on an AiSensy bot means the main number."
    numbers: [String!]!
    "While true, an ACTIVE bot answers only test_numbers."
    test_mode: Boolean!
    test_numbers: [String!]!
    "OpenWA: hours a person's own message in a chat keeps the bot quiet there; 0 never."
    takeover_hours: Int!
    status: AutomationFlowStatus!
    nodes: [AutomationNode!]!
    edges: [AutomationEdge!]!
    "The trigger step's kind — INBOUND_MESSAGE, INBOUND_EMAIL or MANUAL; empty before one is set."
    trigger: String!
    issues: [AutomationIssue!]!
    "Live runs only — a test never counts."
    run_count: Int!
    last_run_at: String
    created_at: String
    updated_at: String
  }

  type AutomationContact {
    name: String!
    phone: String!
    email: String!
  }

  type AutomationStep {
    node_id: ID!
    kind: String!
    "OK, SKIPPED, FAILED or WAITING."
    status: String!
    detail: String!
    at: String!
  }

  "One line of a run's transcript: what came in, what went out, or a note."
  type AutomationMessage {
    id: ID!
    "IN, OUT or SYSTEM."
    direction: String!
    "text, whatsapp_template or email."
    kind: String!
    text: String!
    subject: String!
    html: String!
    template_name: String!
    buttons: [String!]!
    "False for a test preview that was never handed to a provider."
    delivered: Boolean!
    at: String!
  }

  "One walk of a flow for one contact."
  type AutomationRun {
    id: ID!
    flow_id: ID!
    flow_name: String!
    channel: AutomationChannel!
    "WhatsApp only: the provider and number the run talks through."
    provider: WhatsappBotProvider
    account_key: String!
    mode: AutomationRunMode!
    deliver: Boolean!
    status: AutomationRunStatus!
    contact: AutomationContact!
    trigger_text: String!
    trigger_subject: String!
    variables_json: String!
    current_node_id: String!
    steps: [AutomationStep!]!
    messages: [AutomationMessage!]!
    error: String!
    started_at: String
    finished_at: String
    resume_at: String
    wait_until: String
  }

  "An SMTP mailbox from Tech > Environment, as a send step may pick it. Never a credential."
  type AutomationEmailSender {
    id: ID!
    name: String!
    from_address: String!
    is_default: Boolean!
  }

  "A template from Tech > Email Templates and the variables a send step must fill."
  type AutomationEmailTemplate {
    slug: String!
    name: String!
    subject: String!
    variables: [String!]!
  }

  "A Gmail mailbox connected in Tech > Mail Automation — what an incoming-email trigger listens on."
  type AutomationMailbox {
    email: String!
    display_name: String!
    is_active: Boolean!
  }

  type AutomationPromptOption {
    id: ID!
    name: String!
    category: String!
    kind: String!
  }

  """
  Everything the builder picks from, for one channel. The WhatsApp fields are
  empty on an email flow and vice versa, so one query serves both builders.
  """
  type AutomationOptions {
    channel: AutomationChannel!
    "The step kinds this channel (and, for WhatsApp, this provider) may use."
    node_kinds: [String!]!
    "Recipient variables read off the matching Duncit account, e.g. first_name."
    variables: [WaCampaignVariable!]!
    prompts: [AutomationPromptOption!]!
    whatsapp_configured: Boolean!
    project_configured: Boolean!
    campaigns: [AisensyCampaign!]!
    templates: [AisensyTemplate!]!
    saved_campaign_names: [WaCampaignNameOption!]!
    "Where AiSensy's incoming-message webhook must point."
    webhook_url: String!
    "Whether the AiSensy entry in Tech > Environment carries a Webhook Secret. Without one, incoming messages are refused."
    webhook_secret_set: Boolean!
    email_senders: [AutomationEmailSender!]!
    email_templates: [AutomationEmailTemplate!]!
    email_categories: [String!]!
    mailboxes: [AutomationMailbox!]!
    "The onboarding engine actions an OpenWA bot may use, with their exits and variable mapping. Empty elsewhere."
    onboarding_actions: [AutomationOnboardingAction!]!
  }

  "One preconfigured onboarding action: it calls the onboarding engine, so a flow carries no URL or credential."
  type AutomationOnboardingAction {
    action: String!
    "The exits the step offers, e.g. ok / invalid."
    exits: [String!]!
    "Variables it reads besides the reply."
    reads: [String!]!
    "Variables it writes, for later messages to use."
    writes: [String!]!
  }

  input AutomationNodeInput {
    id: ID!
    kind: String!
    x: Float
    y: Float
    "The step's settings, as JSON."
    data: String
  }

  input AutomationEdgeInput {
    id: ID!
    source: ID!
    source_handle: String
    target: ID!
  }

  input SaveAutomationFlowInput {
    "Absent creates a flow; present updates it."
    id: ID
    name: String!
    description: String
    channel: AutomationChannel!
    nodes: [AutomationNodeInput!]!
    edges: [AutomationEdgeInput!]!
    "WhatsApp only. Set when the bot is created; a bot cannot change provider."
    provider: WhatsappBotProvider
    "WhatsApp only: the numbers to switch the bot on for. Left out keeps them."
    numbers: [String!]
    test_mode: Boolean
    "Country code + digits."
    test_numbers: [String!]
    takeover_hours: Int
  }

  input AutomationContactInput {
    name: String!
    "WhatsApp flows: country code + number, digits only."
    phone: String
    "Email flows."
    email: String
  }

  "A test run. The graph is the one on the canvas, so an unsaved change is tested as drawn."
  input AutomationTestInput {
    flow_id: ID!
    nodes: [AutomationNodeInput!]!
    edges: [AutomationEdgeInput!]!
    contact: AutomationContactInput!
    "What the contact writes to start the flow."
    text: String
    subject: String
    "Send and call webhooks for real instead of previewing."
    deliver: Boolean
    "WhatsApp: the number the test talks through; left out is the bot's first number."
    account_key: String
  }

  input AutomationTestReplyInput {
    run_id: ID!
    text: String
    "Take the No reply exit instead of answering."
    timed_out: Boolean
  }

  extend type Query {
    "A channel's flows; for WhatsApp, provider narrows them to one provider's bots."
    automationFlows(channel: AutomationChannel!, provider: WhatsappBotProvider): [AutomationFlow!]!
    automationFlow(id: ID!): AutomationFlow
    "What the builder picks from. For an AiSensy bot, account_key reads that number's campaigns and templates."
    automationOptions(channel: AutomationChannel!, provider: WhatsappBotProvider, account_key: String): AutomationOptions!
    automationRuns(flow_id: ID!, mode: AutomationRunMode, limit: Int): [AutomationRun!]!
    automationRun(id: ID!): AutomationRun
  }

  extend type Mutation {
    "Create or update a flow. A draft may be incomplete; the returned issues say what is left."
    saveAutomationFlow(input: SaveAutomationFlowInput!): AutomationFlow!
    "Activating is refused while the flow has issues."
    setAutomationFlowStatus(id: ID!, status: AutomationFlowStatus!): AutomationFlow!
    deleteAutomationFlow(id: ID!): Boolean!
    duplicateAutomationFlow(id: ID!): AutomationFlow!
    "Start a test run from the test window. Returns the run with its transcript so far."
    startAutomationTest(input: AutomationTestInput!): AutomationRun!
    "Answer a test run that is waiting for the contact, or let it time out."
    resumeAutomationTest(input: AutomationTestReplyInput!): AutomationRun!
    "A live run for one contact, started by hand. Messages are really sent."
    startAutomationRun(flow_id: ID!, contact: AutomationContactInput!, text: String, account_key: String): AutomationRun!
    cancelAutomationRun(id: ID!): AutomationRun!
  }
`;
