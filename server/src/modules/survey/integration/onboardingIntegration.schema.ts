export const onboardingIntegrationTypeDefs = /* GraphQL */ `
  "One parameter of an Onboarding API endpoint."
  type OnboardingApiParam {
    name: String!
    "query or body."
    in: String!
    type: String!
    required: Boolean!
    description: String!
  }

  "One endpoint of the public Onboarding REST API, as the docs and Test API show it."
  type OnboardingApiEndpoint {
    id: ID!
    group: String!
    method: String!
    "Path under base_url, e.g. /availability/dates."
    path: String!
    summary: String!
    "The API-key scope the endpoint needs."
    scope: String!
    "NONE, or EMAIL_CODE when the request must carry the applicant's email-code grant (email_token)."
    applicant_proof: String!
    params: [OnboardingApiParam!]!
    request_example: String
    response_example: String!
    "Read-only endpoints can be run from the Test API button; booking and changes cannot."
    testable: Boolean!
  }

  type OnboardingApiCatalogue {
    "Path every endpoint sits under, relative to the API host."
    base_url: String!
    "Header that carries the API key."
    auth_header: String!
    scopes: [String!]!
    events: [String!]!
    endpoints: [OnboardingApiEndpoint!]!
  }

  "A built-in channel (WEBSITE, OPENWA, EMAIL, MCP) or a partner API client."
  type OnboardingIntegration {
    key: ID!
    kind: String!
    name: String!
    enabled: Boolean!
    scopes: [String!]!
    rate_limit_per_minute: Int!
    "First characters of the client's live key; null when it has none."
    key_prefix: String
    key_last_used_at: String
    last_success_at: String
    last_failure_at: String
    last_error: String!
    updated_at: String
  }

  type OnboardingIntegrationWithKey {
    integration: OnboardingIntegration!
    "The full API key, shown exactly once. It is never stored and cannot be shown again."
    raw_key: String!
  }

  "A partner endpoint that receives signed onboarding events."
  type OnboardingCallbackHook {
    id: ID!
    name: String!
    url: String!
    events: [String!]!
    "Last four characters of the signing secret."
    secret_hint: String!
    enabled: Boolean!
    last_success_at: String
    last_failure_at: String
    updated_at: String
  }

  type OnboardingSavedHook {
    hook: OnboardingCallbackHook!
    "The signing secret of a NEW hook, shown exactly once; null after an edit."
    secret: String
  }

  type OnboardingDeliveryAttempt {
    at: String!
    ok: Boolean!
    status_code: Int
    duration_ms: Int!
    error: String!
  }

  "One event sent on one channel (WEBHOOK or OPENWA) to one target, with its retries."
  type OnboardingDelivery {
    id: ID!
    channel: String!
    event: String!
    idempotency_key: String!
    correlation_id: String!
    hook_id: ID
    meeting_id: ID
    "PENDING, SUCCESS, FAILED (a test) or DEAD (gave up after every retry)."
    status: String!
    attempts: Int!
    next_attempt_at: String
    last_error: String!
    "The body sent, as JSON, with the phone masked."
    payload: String!
    history: [OnboardingDeliveryAttempt!]!
    test: Boolean!
    created_at: String
  }

  type OnboardingDeliveryTablePage {
    rows: [OnboardingDelivery!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One line of the Integration Logs. Credentials, codes, tokens, emails and phones are masked before they are stored."
  type OnboardingIntegrationLog {
    id: ID!
    "API_REQUEST, CALLBACK, WHATSAPP_IN, WHATSAPP_OUT, EMAIL, MEETING, BOT_SESSION, MCP_TOOL or DELIVERY_RECEIPT."
    kind: String!
    "SUCCESS, FAILED, RETRYING or SKIPPED."
    status: String!
    source: String
    integration: String!
    event_type: String!
    correlation_id: String!
    applicant_id: String!
    meeting_id: String!
    request_no: String!
    crm_lead_id: String!
    duration_ms: Int!
    retry_count: Int!
    error: String!
    summary: String!
    request: String!
    response: String!
    delivery_id: ID
    created_at: String
  }

  type OnboardingIntegrationLogTablePage {
    rows: [OnboardingIntegrationLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Which channels carry one onboarding event."
  type OnboardingEventChannel {
    event: String!
    "Sent by the email system with its own templates and rules."
    email: Boolean!
    openwa: Boolean!
    "False for an event OpenWA never carries (the email code)."
    openwa_available: Boolean!
    openwa_text: String!
    "True when switching OpenWA on moves this WhatsApp message off AiSensy."
    replaces_aisensy: Boolean!
  }

  type OnboardingChannelSettings {
    "The OpenWA account key onboarding messages go out from."
    openwa_account: String!
    events: [OnboardingEventChannel!]!
    updated_at: String
  }

  type OnboardingIntegrationHealthRow {
    key: ID!
    name: String!
    kind: String!
    enabled: Boolean!
    healthy: Boolean!
    last_success_at: String
    last_failure_at: String
  }

  type OnboardingIntegrationHealth {
    integrations: [OnboardingIntegrationHealthRow!]!
    deliveries_pending: Int!
    deliveries_failed: Int!
    deliveries_dead: Int!
    openwa_connected_accounts: [String!]!
  }

  "One validation finding: PASS, WARN or FAIL."
  type OnboardingIntegrationCheck {
    key: String!
    status: String!
    message: String!
    detail: String!
  }

  type OnboardingApiTestResult {
    endpoint_id: ID!
    ok: Boolean!
    duration_ms: Int!
    correlation_id: String!
    "The response as JSON, masked."
    response: String!
    error: String!
  }

  "An applicant's onboarding meeting as staff and the bot see it."
  type OnboardingApplicantStatus {
    meeting_id: ID!
    request_no: String
    kind: String!
    kind_label: String!
    status: String!
    approval_status: String!
    source: String!
    slot_at: String
    slot_date: String!
    slot_time: String!
    meeting_link: String
    cancel_reason: String
    reschedule_count: Int!
  }

  input OnboardingApiClientInput {
    "What the partner is called, up to 80 characters."
    name: String!
    "Onboarding scopes the key may use; see onboardingApiCatalogue.scopes."
    scopes: [String!]!
    "Requests per minute, 1 to 600. Defaults to 60."
    rate_limit_per_minute: Int
  }

  input OnboardingIntegrationUpdateInput {
    "New name, up to 80 characters."
    name: String
    "Switch the integration on or off. Off refuses its requests and messages at once."
    enabled: Boolean
    "API clients only: the scopes the key may use."
    scopes: [String!]
    "Requests per minute, 1 to 600."
    rate_limit_per_minute: Int
  }

  input OnboardingCallbackHookInput {
    "Leave out to create a hook; give it to edit one."
    id: ID
    "What the hook is called, up to 80 characters."
    name: String!
    "A public https URL. Private and local addresses are refused."
    url: String!
    "Events the hook receives; see onboardingApiCatalogue.events."
    events: [String!]!
    "Defaults to true."
    enabled: Boolean
  }

  input OnboardingEventChannelInput {
    "An event from onboardingApiCatalogue.events."
    event: String!
    "Send this event on OpenWA too. Moves it off AiSensy where replaces_aisensy is true."
    openwa: Boolean!
    "The WhatsApp message. Placeholders: {{name}} {{kind}} {{date}} {{time}} {{link}} {{request_no}} {{reason}}. Up to 2000 characters."
    openwa_text: String
  }

  input OnboardingChannelSettingsInput {
    "OpenWA account key to send from; required once any event is on."
    openwa_account: String
    "Only the events to change; the rest stay as they are."
    events: [OnboardingEventChannelInput!]
  }

  extend type Query {
    "The public Onboarding REST API: endpoints, parameters, scopes, examples and callback events."
    onboardingApiCatalogue: OnboardingApiCatalogue!
    "Every onboarding integration with its switch, scopes, rate limit and last success."
    onboardingIntegrations: [OnboardingIntegration!]!
    onboardingCallbackHooks: [OnboardingCallbackHook!]!
    "Callbacks and OpenWA messages sent, with each attempt."
    onboardingDeliveriesTable(
      "Search, sort, filter (channel, event, status, created_at) and page."
      query: TableQueryInput
    ): OnboardingDeliveryTablePage!
    "The Integration Logs, masked."
    onboardingIntegrationLogsTable(
      "Search, sort, filter (kind, status, source, integration, event_type, created_at) and page."
      query: TableQueryInput
    ): OnboardingIntegrationLogTablePage!
    onboardingIntegrationLog(
      "The log row's id."
      id: ID!
    ): OnboardingIntegrationLog
    "Which events go by email, OpenWA or both, and the OpenWA messages."
    onboardingChannelSettings: OnboardingChannelSettings!
    onboardingIntegrationHealth: OnboardingIntegrationHealth!
    "Everything that would stop an applicant booking on any channel, worst first."
    validateOnboardingIntegration: [OnboardingIntegrationCheck!]!
    "An applicant's meeting by its booking reference."
    onboardingApplicantStatus(
      "The booking reference, e.g. DUN-HOST-000123."
      request_no: String!
    ): OnboardingApplicantStatus
  }

  extend type Mutation {
    "Creates a partner API client and its key. The key is returned once."
    createOnboardingApiClient(input: OnboardingApiClientInput!): OnboardingIntegrationWithKey!
    updateOnboardingIntegration(
      "The integration key, e.g. OPENWA or API_1A2B3C4D."
      key: ID!
      input: OnboardingIntegrationUpdateInput!
    ): OnboardingIntegration!
    "Revokes the client's key and issues a new one, returned once."
    rotateOnboardingApiKey(
      "The API client's integration key."
      key: ID!
    ): OnboardingIntegrationWithKey!
    "Revokes the client's key and switches it off. Its logs stay."
    revokeOnboardingApiClient(
      "The API client's integration key."
      key: ID!
    ): OnboardingIntegration!
    saveOnboardingCallbackHook(input: OnboardingCallbackHookInput!): OnboardingSavedHook!
    deleteOnboardingCallbackHook(
      "The hook's id."
      id: ID!
    ): Boolean!
    "Sends one signed sample event to the hook now."
    testOnboardingCallbackHook(
      "The hook's id."
      id: ID!
      "Which event to sample; defaults to the hook's first."
      event: String
    ): OnboardingDelivery!
    "Sends a FAILED or DEAD delivery again now."
    retryOnboardingDelivery(
      "The delivery's id."
      id: ID!
    ): OnboardingDelivery!
    saveOnboardingChannelSettings(input: OnboardingChannelSettingsInput!): OnboardingChannelSettings!
    "Runs one read-only endpoint, exactly as a partner's request would."
    testOnboardingApi(
      "A testable endpoint id from onboardingApiCatalogue."
      endpoint_id: ID!
      "The endpoint's parameters as a JSON object of name to value, e.g. kind HOST for the dates endpoint."
      params: String
    ): OnboardingApiTestResult!
    "Runs every read-only endpoint once. Nothing is booked, changed or emailed."
    runOnboardingSafeTests: [OnboardingApiTestResult!]!
  }
`;
