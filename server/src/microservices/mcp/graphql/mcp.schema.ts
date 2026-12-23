export const mcpTypeDefs = /* GraphQL */ `
  "One MCP connector URL — the gateway, or one console's own."
  type McpConnector {
    key: String!
    label: String!
    url: String!
    "The console whose access opens it (empty for the gateway)."
    portal: String!
    categories: [String!]!
    "Whether the signed-in person can open it."
    accessible: Boolean!
    "Tools this person would see on it with a read & write connection."
    tool_count: Int!
  }

  "A partner studio's own MCP connector, as the Partners app lists it. A partner connects an AI app to it without an MCP role."
  type PartnerMcpConnector {
    "venue-studio, host-studio, club-studio or brand-studio."
    key: String!
    "The studio's name, e.g. Venue Studio."
    label: String!
    "The connector URL to add to the AI app (Claude, ChatGPT…)."
    url: String!
    "The partner role that opens it: VENUE_OWNER, HOST, CLUB_ADMIN or ECOMM_MANAGER."
    role: String!
    "The tool categories it serves."
    categories: [String!]!
    "Tools this person would see on it with a read & write connection; 0 without the role."
    tool_count: Int!
    "Whether this person can connect an AI app to it now."
    accessible: Boolean!
    "Why not, when accessible is false: NO_ROLE (not this kind of partner), FLAG (switched off by Duncit) or PLAN (no venue of theirs on a plan that includes it). Null when accessible."
    locked_reason: String
  }

  "One MCP tool, as the console's Tools page lists it."
  type McpToolInfo {
    name: String!
    title: String!
    description: String!
    category: String!
    category_label: String!
    "QUERY, MUTATION or CURATED."
    kind: String!
    "READ, WRITE or DESTRUCTIVE."
    risk: String!
    needs_confirmation: Boolean!
    reaches_outside: Boolean!
    "Connector keys that list it (gateway reaches every tool through mcp_call_tool)."
    endpoints: [String!]!
    "Whether the signed-in person could use it on a read & write connection."
    available: Boolean!
    unavailable_reason: String
    "The tool's parameters as a JSON Schema document (JSON text)."
    input_schema: String!
  }

  type McpCategoryCount {
    category: String!
    label: String!
    tools: Int!
  }

  type McpCatalog {
    total: Int!
    categories: [McpCategoryCount!]!
    tools: [McpToolInfo!]!
  }

  "How many operations of one API module are tools, say what they do, or stay out."
  type McpCoverageModule {
    module: String!
    "Its MCP category; null when the whole module is kept out."
    category: String
    category_label: String
    operations: Int!
    tools: Int!
    documented: Int!
    exempt: Int!
  }

  "An API operation that is not an MCP tool, and why."
  type McpCoverageExemption {
    field: String!
    "QUERY or MUTATION."
    kind: String!
    module: String!
    reason: String!
    "SECURITY_RESTRICTED, HUMAN_ONLY, SYSTEM_ONLY, SERVED_BY_OTHER_TOOL or OPTIONAL; null when nobody has classified the reason yet."
    exposure: String
  }

  "A tool whose description is only its field's name: an AI client cannot tell what it does."
  type McpCoverageGap {
    name: String!
    field: String!
    kind: String!
    module: String!
    category: String!
    category_label: String!
    risk: String!
  }

  type McpCoverageClassCount {
    exposure: String!
    operations: Int!
  }

  "MCP coverage of the API: what an AI client can reach, what it is told, and why the rest stays out."
  type McpCoverage {
    "Every Query and Mutation the API serves (Duncit Lite's included)."
    operations: Int!
    "Operations that are MCP tools — the eligible ones."
    tools: Int!
    "Hand-written tools beside them (meta, OpenWA, Lite, CRM…)."
    curated_tools: Int!
    eligible: Int!
    "Eligible operations at least one connector lists."
    covered: Int!
    coverage_pct: Float!
    "Tools that say more than their field's name."
    documented: Int!
    documented_pct: Float!
    needing_confirmation: Int!
    "Tool names no connector lists."
    unlisted: [String!]!
    by_class: [McpCoverageClassCount!]!
    modules: [McpCoverageModule!]!
    exemptions: [McpCoverageExemption!]!
    undocumented: [McpCoverageGap!]!
    "Exemptions whose reason has no class yet; CI fails while this is not empty."
    unclassified: [McpCoverageExemption!]!
  }

  "One bucket of the usage dashboard — a tool, a category, an app, a connector, a day or a person."
  type McpUsageBucket {
    key: String!
    calls: Int!
    errors: Int!
    blocked: Int!
    input_tokens: Int!
    output_tokens: Int!
    cost: Float!
    avg_ms: Int!
    last_at: String
  }

  type McpUsageTotals {
    calls: Int!
    errors: Int!
    blocked: Int!
    users: Int!
    input_tokens: Int!
    output_tokens: Int!
    cost: Float!
    avg_ms: Int!
    last_at: String
  }

  type McpUsageSummary {
    "ALL for MCP managers, MINE for everyone else."
    scope: String!
    from: String!
    to: String!
    time_zone: String!
    totals: McpUsageTotals!
    by_tool: [McpUsageBucket!]!
    by_category: [McpUsageBucket!]!
    by_client: [McpUsageBucket!]!
    by_endpoint: [McpUsageBucket!]!
    by_status: [McpUsageBucket!]!
    by_day: [McpUsageBucket!]!
    "MCP managers only — empty for everyone else."
    by_user: [McpUsageBucket!]!
  }

  "One MCP tool call — who, which tool, from which app, why, with what, and how it went."
  type McpToolCall {
    id: ID!
    created_at: String!
    user_id: ID!
    user_email: String
    connection_id: ID
    client_name: String!
    user_agent: String
    ip: String
    endpoint: String!
    tool: String!
    category: String!
    kind: String!
    risk: String!
    "The reason the AI gave (mcp_reason)."
    reason: String
    "The arguments as JSON — credentials redacted, long values cut."
    args_preview: String!
    "OK, ERROR, DENIED, BLOCKED or INVALID."
    status: String!
    error_code: String
    error_message: String
    duration_ms: Int!
    input_tokens: Int!
    output_tokens: Int!
    cost: Float!
    currency: String!
    injection_flags: [String!]!
    guard_mode: String!
  }

  type McpToolCallTablePage {
    rows: [McpToolCall!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One approved AI app connection."
  type McpConnection {
    id: ID!
    user_id: ID!
    user_email: String
    client_id: String!
    client_name: String!
    scopes: [String!]!
    resource: String!
    "ACTIVE, REVOKED or EXPIRED."
    status: String!
    created_at: String!
    last_used_at: String
    last_ip: String
    user_agent: String
    revoked_at: String
    revoked_reason: String
  }

  type McpConnectionTablePage {
    rows: [McpConnection!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type McpSettings {
    write_tools_enabled: Boolean!
    "block or warn."
    default_injection_guard: String!
    disabled_tools: [String!]!
    disabled_categories: [String!]!
    token_price_input_per_million: Float!
    token_price_output_per_million: Float!
    currency: String!
    trusted_redirect_hosts: [String!]!
    allow_untrusted_clients: Boolean!
    updated_at: String
    updated_by: ID
  }

  input McpSettingsInput {
    write_tools_enabled: Boolean
    default_injection_guard: String
    disabled_tools: [String!]
    disabled_categories: [String!]
    token_price_input_per_million: Float
    token_price_output_per_million: Float
    currency: String
    trusted_redirect_hosts: [String!]
    allow_untrusted_clients: Boolean
  }

  "What the consent page shows before the person approves an AI app."
  type McpAuthorizationRequest {
    id: ID!
    client_name: String!
    client_uri: String
    "Where the app sends the person back after approving."
    redirect_host: String!
    "Whether that host is on the MCP settings' trusted list."
    trusted: Boolean!
    requests_write: Boolean!
    resource: String!
    endpoint_label: String!
    expires_at: String!
    "False when this account may not use the connector asked for (no MCP role, and not that studio's partner) — it may only decline."
    can_approve: Boolean!
  }

  type McpAuthorizationDecision {
    "Send the browser here to finish."
    redirect_url: String!
  }

  extend type Query {
    "Every MCP connector URL, and which of them the signed-in person can open."
    mcpConnectors: [McpConnector!]!
    "The four partner studio connectors (Venue, Host, Club Admin and Brand Studio) with their URLs, and for each whether the signed-in person can connect an AI app to it and why not. Needs a sign-in, not an MCP role."
    myPartnerMcpConnectors: [PartnerMcpConnector!]!
    "The tool catalog, optionally for one connector or category, or matching a word."
    mcpCatalog(endpoint: String, category: String, search: String): McpCatalog!
    "MCP coverage: every API operation, whether it is a tool, whether it says what it does, and why the rest stay out."
    mcpCoverage: McpCoverage!
    "The usage dashboard. Everyone sees their own; MCP managers see everyone (or one person)."
    mcpUsageSummary(from: String, to: String, user_id: ID): McpUsageSummary!
    "Activity — every tool call, newest first (own calls, or everyone's for MCP managers)."
    mcpToolCallsTable(query: TableQueryInput): McpToolCallTablePage!
    mcpToolCall(id: ID!): McpToolCall
    myMcpConnections: [McpConnection!]!
    "Connections — own, or everyone's for MCP managers."
    mcpConnectionsTable(query: TableQueryInput): McpConnectionTablePage!
    "MCP managers only."
    mcpSettings: McpSettings!
    mcpAuthorizationRequest(id: ID!): McpAuthorizationRequest!
  }

  extend type Mutation {
    "Approve an AI app on the consent page. allow_write grants tools that change data."
    approveMcpAuthorization(id: ID!, allow_write: Boolean!): McpAuthorizationDecision!
    denyMcpAuthorization(id: ID!): McpAuthorizationDecision!
    "End a connection — your own, or anyone's for MCP managers."
    revokeMcpConnection(id: ID!): McpConnection!
    "MCP managers only."
    updateMcpSettings(input: McpSettingsInput!): McpSettings!
  }
`;
