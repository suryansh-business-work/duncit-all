/**
 * SigNoz: the warnings and errors every Duncit surface sends, read through the
 * API key saved in Tech → Environment Variables → SigNoz. Read-only. The MCP
 * serves each query as a `logs_signoz_*` tool.
 */
export const signozTypeDefs = /* GraphQL */ `
  enum SignozLevel {
    ERROR
    WARN
  }

  enum SignozEnvironment {
    PRODUCTION
    STAGING
    LOCALHOST
  }

  "Narrows the records a SigNoz question covers. Every field is optional; together they all apply."
  input SignozFilterInput {
    "An app (server, mWeb, mobileApp, crmApp, website) or a portal key (crm, tech, finance, …)."
    surface: String
    "ERROR or WARN. Left out, both."
    level: SignozLevel
    environment: SignozEnvironment
    "Text the message or the error message contains, case ignored."
    search: String
    "The page attribute exactly, e.g. graphql, Home, Leads."
    page: String
    "The component attribute exactly, e.g. PaymentService."
    component: String
    "The signed-in person's user id the record carries."
    user_id: String
    "ISO 8601 start. Left out, one day before to."
    from: String
    "ISO 8601 end. Left out, now."
    to: String
  }

  "A SigNoz filter plus paging, for reading the records themselves."
  input SignozLogsInput {
    "An app (server, mWeb, mobileApp, crmApp, website) or a portal key (crm, tech, finance, …)."
    surface: String
    "ERROR or WARN. Left out, both."
    level: SignozLevel
    environment: SignozEnvironment
    "Text the message or the error message contains, case ignored."
    search: String
    "The page attribute exactly, e.g. graphql, Home, Leads."
    page: String
    "The component attribute exactly, e.g. PaymentService."
    component: String
    "The signed-in person's user id the record carries."
    user_id: String
    "ISO 8601 start. Left out, one day before to."
    from: String
    "ISO 8601 end. Left out, now."
    to: String
    "Records to return, newest first (1–200, default 50)."
    limit: Int
    "Records to skip, for the next page."
    offset: Int
  }

  type SignozStatus {
    connected: Boolean!
    url: String
    version: String
    dashboards: Int
    "Connected, or what is wrong and where to fix it."
    message: String!
  }

  type SignozLog {
    time: String!
    level: String!
    environment: String!
    app: String
    portal: String
    platform: String
    os: String
    page: String
    component: String
    "The error message, else the log body (first 500 characters)."
    message: String!
    error_name: String
    "First 4,000 characters of the stack."
    error_stack: String
    url: String
    user_id: String
    app_version: String
    service: String
    "The record's data.* attributes as a JSON object."
    data_json: String
  }

  type SignozLogPage {
    logs: [SignozLog!]!
    "True when more records match: ask again with offset + limit."
    has_more: Boolean!
    from: String!
    to: String!
  }

  type SignozCount {
    key: String!
    errors: Int!
    warnings: Int!
  }

  type SignozTopMessage {
    message: String!
    errors: Int!
    warnings: Int!
    last_seen: String!
  }

  type SignozLocation {
    page: String
    component: String
    errors: Int!
    warnings: Int!
  }

  type SignozSummary {
    from: String!
    to: String!
    errors: Int!
    warnings: Int!
    "Distinct signed-in people on a warning or error."
    people_affected: Int!
    "Per app, or per portal key for a portal's records."
    by_surface: [SignozCount!]!
    by_environment: [SignozCount!]!
    "The 25 most frequent messages."
    top_messages: [SignozTopMessage!]!
    "The 25 pages and components with the most errors."
    by_location: [SignozLocation!]!
  }

  type SignozDashboard {
    id: String!
    title: String!
    description: String
    url: String!
  }

  extend type Query {
    "Whether SigNoz is connected: its URL, version and how many dashboards it holds. Check this first."
    signozStatus: SignozStatus!
    "Warnings and errors from SigNoz, newest first, narrowed by surface, level, environment, text, page, component, person and time."
    signozLogs(input: SignozLogsInput): SignozLogPage!
    "Counts for a time range: errors, warnings, people affected, per surface and environment, top messages and the pages they come from."
    signozSummary(input: SignozFilterInput): SignozSummary!
    "Every SigNoz dashboard (one per app and per portal) with its link."
    signozDashboards: [SignozDashboard!]!
  }
`;
