/**
 * Tech › OpenWA and the openwa_* MCP tools. Every answer that reads WhatsApp carries an OpenWaEvidence:
 * how verified it is, where it came from, when, for which account and chat, how complete, and why.
 * Free-form gateway answers travel as JSON text (`data_json`, `input_json`), credentials taken out.
 */
export const openwaTypeDefs = /* GraphQL */ `
  enum OpenWaVerification {
    VERIFIED
    PARTIALLY_VERIFIED
    UNVERIFIED
    UNSUPPORTED
    NO_DATA
  }

  enum OpenWaHistoryMode {
    LIVE
    CACHED
    AUTO
  }

  type OpenWaEvidenceScope {
    account_id: String
    account_phone: String
    chat_id: String
    "PERSON, LID, GROUP, CHANNEL, STATUS or BROADCAST."
    chat_kind: String
  }

  type OpenWaEvidenceCapability {
    op: String!
    tool: String
    access: String!
    engines: String!
    engine: String
    supported: Boolean
  }

  type OpenWaEvidencePage {
    limit: Int
    offset: Int
    returned: Int!
    has_more: Boolean
    complete: Boolean!
  }

  type OpenWaEvidenceError {
    code: String!
    message: String!
    http_status: Int
  }

  type OpenWaEvidence {
    "OK or ERROR."
    status: String!
    verification: OpenWaVerification!
    "OPENWA_LIVE, OPENWA_STORE, DUNCIT_CACHE, DUNCIT_REGISTRY or DUNCIT_EVENTS."
    source: String!
    live: Boolean!
    synced_at: String!
    timezone: String!
    scope: OpenWaEvidenceScope!
    capability: OpenWaEvidenceCapability
    evidence_ids: [String!]!
    page: OpenWaEvidencePage
    error: OpenWaEvidenceError
    reasons: [String!]!
    "The gateway's answer as JSON text, credentials and inline media taken out."
    data_json: String
  }

  type OpenWaReaction {
    emoji: String!
    sender_id: String!
  }

  type OpenWaHistoryMessage {
    id: String!
    chat_id: String!
    "IN or OUT."
    direction: String!
    sender_id: String
    sender_name: String
    sender_phone: String
    type: String!
    text: String!
    timestamp: String
    quoted_id: String
    quoted_text: String
    mentions: [String!]!
    forwarded: Boolean!
    has_media: Boolean!
    media_mime_type: String
    media_file_name: String
    media_size_bytes: Float
    delivery_status: String
    reactions: [OpenWaReaction!]!
  }

  type OpenWaChatInfo {
    jid: String!
    kind: String!
    name: String
    is_community: Boolean!
    community_jid: String
    description: String
    participants_count: Int
  }

  type OpenWaChatHistory {
    evidence: OpenWaEvidence!
    chat: OpenWaChatInfo
    messages: [OpenWaHistoryMessage!]!
    live_read_at: String
    cache_newest_at: String
  }

  input OpenWaHistoryInput {
    "A linked account's id (openwaAccounts); the first connected one when left out."
    account_id: String
    "A phone number, a JID (…@c.us, …@lid), a group (…@g.us) or a channel (…@newsletter)."
    chat_id: String!
    limit: Int
    mode: OpenWaHistoryMode
    since: String
    until: String
  }

  type OpenWaAccount {
    id: String!
    phone: String
    name: String
    status: String!
    is_primary: Boolean!
    blocked: Boolean!
    "The engine the account is linked on: whatsapp-web.js or baileys. It decides which capabilities it can run."
    engine: String!
  }

  type OpenWaLiveTest {
    verification: String!
    checked_at: String!
    http_status: Int
    message: String!
  }

  type OpenWaCapability {
    op: String!
    method: String!
    path: String!
    area: String!
    access: String!
    "IMPLEMENTED, EXISTING, EXCLUDED or UNASSESSED."
    status: String!
    tool: String
    engines: String!
    outward: Boolean!
    reason: String
    note: String!
    enabled: Boolean!
    "An engine a connected account runs can do it; null when no engine is known."
    engine_supported: Boolean
    "Mapped to a tool, switched on, and a connected account's engine can do it: it can run now."
    executable: Boolean!
    "A live check or a real run against the live gateway answered OK (never a mocked test)."
    verified: Boolean!
    test: OpenWaLiveTest
    "The last real run that answered OK, in the last 90 days (OpenWA audit log)."
    last_ok_at: String
    "The last real run that failed, in the last 90 days."
    last_failed_at: String
    "Why the last failed run failed: its code and HTTP status."
    last_failure: String
    "What still needs doing about it; null when nothing."
    gap: String
    "JSON Schema of the tool's input (account_id instead of the session); null when Duncit does not run it."
    input_schema_json: String
  }

  type OpenWaCount {
    key: String!
    count: Int!
  }

  "Coverage of one area of the gateway (messages, groups, …)."
  type OpenWaAreaCoverage {
    area: String!
    eligible: Int!
    mapped: Int!
    executable: Int!
    verified: Int!
    coverage_pct: Float!
  }

  "What one WhatsApp engine can run of what Duncit maps."
  type OpenWaEngineCoverage {
    "whatsapp-web.js or baileys."
    engine: String!
    "A connected account runs this engine."
    connected: Boolean!
    can_run: Int!
    "Mapped operations only this engine can run."
    only_here: Int!
    coverage_pct: Float!
  }

  type OpenWaCoverage {
    assessed_version: String!
    "The engine the first gateway runs (engines lists every engine a connected account runs)."
    engine: String
    "The engines the connected accounts run."
    engines: [String!]!
    total: Int!
    "Operations not excluded: what Duncit should offer."
    eligible: Int!
    "Eligible operations a tool runs (openwa_* or crm_wa_*)."
    mapped: Int!
    "Eligible operations no tool runs."
    missing: Int!
    "Mapped operations listed as tools (mcp_list_tools / mcp_search_tools)."
    discoverable: Int!
    enabled: Int!
    disabled: Int!
    executable: Int!
    "Mapped operations no connected account's engine can run."
    engine_unsupported: Int!
    live_tested: Int!
    failed: Int!
    pending_verification: Int!
    excluded: Int!
    coverage_pct: Float!
    executable_pct: Float!
    verified_pct: Float!
    last_ok_at: String
    last_failed_at: String
    by_area_coverage: [OpenWaAreaCoverage!]!
    by_engine: [OpenWaEngineCoverage!]!
    by_status: [OpenWaCount!]!
    by_access: [OpenWaCount!]!
    by_area: [OpenWaCount!]!
    by_reason: [OpenWaCount!]!
    tested: Int!
    verified: Int!
    gaps: Int!
    returned: Int!
    rows: [OpenWaCapability!]!
  }

  input OpenWaCoverageFilter {
    status: String
    access: String
    area: String
    search: String
    gaps_only: Boolean
  }

  type OpenWaWebhookState {
    account_id: String!
    "CREATED, UPDATED, REGISTERED, FAILED or NOT_CONFIGURED."
    status: String!
    webhook_id: String
    active: Boolean
    last_triggered_at: String
    message: String
  }

  type OpenWaDiagnosticCheck {
    key: String!
    "OK, WARN or FAIL."
    state: String!
    message: String!
  }

  "One OpenWA gateway: each runs one WhatsApp engine."
  type OpenWaGatewayState {
    "whatsapp-web.js or baileys."
    engine: String!
    "This stack runs a gateway for the engine."
    configured: Boolean!
    reachable: Boolean!
    version: String
    message: String!
  }

  type OpenWaDiagnostics {
    checked_at: String!
    "Each gateway (engine) this stack can run, and whether it answers."
    gateways: [OpenWaGatewayState!]!
    reachable: Boolean!
    gateway_version: String
    assessed_version: String!
    version_drift: Boolean!
    engine: String
    unassessed: Int!
    accounts: [OpenWaAccount!]!
    webhooks: [OpenWaWebhookState!]!
    last_event_at: String
    events_last_24h: Int!
    delivery_failures: Int
    checks: [OpenWaDiagnosticCheck!]!
  }

  type OpenWaEvent {
    id: ID!
    event: String!
    account_id: String
    chat_id: String
    message_id: String
    occurred_at: String!
    received_at: String!
    deliveries: Int!
    idempotency_key: String!
    data_json: String!
  }

  type OpenWaEventPage {
    items: [OpenWaEvent!]!
    total: Int!
    page: Int!
    page_size: Int!
    last_received_at: String
  }

  input OpenWaEventFilter {
    "An event name (message.reaction) or a family (message.*)."
    event: String
    account_id: String
    chat_id: String
    message_id: String
    since: String
    until: String
  }

  type OpenWaAuditRow {
    id: ID!
    at: String!
    user_id: String
    user_name: String!
    via: String!
    op: String!
    tool: String
    access: String!
    account_id: String
    chat_id: String
    outcome: String!
    code: String
    http_status: Int
    verification: String
    reason: String!
    input_summary: String!
    duration_ms: Int!
  }

  type OpenWaAuditPage {
    items: [OpenWaAuditRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input OpenWaAuditFilter {
    op: String
    account_id: String
    chat_id: String
    user_id: String
    outcome: String
    access: String
    via: String
    since: String
    until: String
  }

  type OpenWaDayCalls {
    day: String!
    ok: Int!
    refused: Int!
    failed: Int!
  }

  type OpenWaAnalytics {
    days: Int!
    since: String!
    timezone: String!
    calls: Int!
    calls_by_day: [OpenWaDayCalls!]!
    top_capabilities: [OpenWaCount!]!
    by_via: [OpenWaCount!]!
    refusals_by_code: [OpenWaCount!]!
    sends_by_account: [OpenWaCount!]!
    events: Int!
    events_by_type: [OpenWaCount!]!
  }

  type OpenWaSettings {
    read_roles: [String!]!
    write_roles: [String!]!
    destructive_roles: [String!]!
    assignable_roles: [String!]!
    disabled_capabilities: [String!]!
    blocked_accounts: [String!]!
    blocked_chats: [String!]!
    group_writes_need_allowlist: Boolean!
    allowed_write_chats: [String!]!
    writes_per_minute: Int!
    writes_per_hour: Int!
    sends_per_day_per_account: Int!
    event_retention_days: Int!
    audit_retention_days: Int!
    events_enabled: Boolean!
    "Whether OPENWA_WEBHOOK_URL is set on this server (the address itself stays on the server)."
    webhook_url_set: Boolean!
    updated_by: String
    updated_at: String
  }

  input OpenWaSettingsInput {
    read_roles: [String!]
    write_roles: [String!]
    destructive_roles: [String!]
    disabled_capabilities: [String!]
    blocked_accounts: [String!]
    blocked_chats: [String!]
    group_writes_need_allowlist: Boolean
    allowed_write_chats: [String!]
    writes_per_minute: Int
    writes_per_hour: Int
    sends_per_day_per_account: Int
    event_retention_days: Int
    audit_retention_days: Int
    events_enabled: Boolean
  }

  type OpenWaLiveCheckResult {
    op: String!
    tool: String
    verification: String!
    http_status: Int
    message: String!
  }

  extend type Query {
    "Run one READ capability from the registry (openwaCoverage lists them). input_json: the tool's arguments as a JSON object."
    openwaRead(capability: String!, input_json: String, reason: String): OpenWaEvidence!
    "Messages of any chat (person, privacy id, group, channel) with sender, quotes, mentions, reactions, media and delivery status."
    openwaChatHistory(input: OpenWaHistoryInput!): OpenWaChatHistory!
    "The same for a group (…@g.us) only, with the group's name, community and size."
    openwaGroupChatHistory(input: OpenWaHistoryInput!): OpenWaChatHistory!
    openwaAccounts: [OpenWaAccount!]!
    openwaCoverage(filter: OpenWaCoverageFilter): OpenWaCoverage!
    openwaDiagnostics: OpenWaDiagnostics!
    openwaEvents(filter: OpenWaEventFilter, page: Int, page_size: Int): OpenWaEventPage!
    openwaAnalytics(days: Int): OpenWaAnalytics!
    openwaAuditLog(filter: OpenWaAuditFilter, page: Int, page_size: Int): OpenWaAuditPage!
    openwaSettings: OpenWaSettings!
  }

  extend type Mutation {
    "Run one WRITE or DESTRUCTIVE capability from the registry; reason is kept in the audit log."
    openwaWrite(capability: String!, input_json: String, reason: String!): OpenWaEvidence!
    updateOpenwaSettings(input: OpenWaSettingsInput!): OpenWaSettings!
    "Register Duncit's webhook on every linked account, or set its events and secret again."
    openwaEnsureWebhooks: [OpenWaWebhookState!]!
    "Run every safe read against the live gateway and keep each result as that capability's last test."
    runOpenwaLiveChecks(account_id: String): [OpenWaLiveCheckResult!]!
  }
`;
