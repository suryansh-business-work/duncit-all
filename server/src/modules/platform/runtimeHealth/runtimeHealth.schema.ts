import gql from 'graphql-tag';

export const runtimeHealthTypeDefs = gql`
  "One app or portal's errors in the window (TelemetryLog, grouped by source)."
  type RuntimeHealthApp {
    "The surface key, e.g. mWeb, mobileApp:ios, portal:crm, server."
    source: String!
    errors: Int!
    "Errors that took a page or the whole surface down: a boundary that caught, or a fatal global error."
    crashes: Int!
    warnings: Int!
    lastSeenAt: String
    "The newest app version this surface reported in the window."
    latestRelease: String
  }

  "One page of one app, ranked by how many errors it logged."
  type RuntimeHealthRoute {
    source: String!
    page: String!
    errors: Int!
    lastMessage: String
    lastSeenAt: String
  }

  "A GraphQL operation that answered with errors (GraphQL Monitor rollups)."
  type RuntimeHealthApiFailure {
    operation: String!
    "Requests that answered with at least one error."
    errors: Int!
    requests: Int!
    "errors / requests, from 0 to 1."
    errorRate: Float!
  }

  type RuntimeHealthTrendPoint {
    "The bucket's start: an ISO hour (2026-12-02T10:00:00.000Z) up to 48 hours, a date (2026-12-02) past that."
    bucket: String!
    errors: Int!
    crashes: Int!
  }

  "One deploy-workflow run in this environment."
  type RuntimeDeployment {
    id: ID!
    environment: String!
    "The git sha that was deployed."
    release: String!
    services: [String!]!
    "STARTED | HEALTHY | FAILED | ROLLED_BACK"
    status: String!
    smokePassed: Boolean
    smokeSummary: String
    rolledBack: Boolean!
    startedAt: String!
    finishedAt: String
    runUrl: String
  }

  type RuntimeHealthOverview {
    "This server's environment: localhost, staging or production."
    environment: String!
    "The window, in hours (1 to 720)."
    hours: Int!
    generatedAt: String!
    "The release this server is running (its git sha), or unknown."
    release: String!
    totalErrors: Int!
    totalCrashes: Int!
    apps: [RuntimeHealthApp!]!
    "The 20 pages with the most errors."
    failedRoutes: [RuntimeHealthRoute!]!
    "The 20 GraphQL operations with the most failed requests."
    apiFailures: [RuntimeHealthApiFailure!]!
    trend: [RuntimeHealthTrendPoint!]!
    "The 20 latest deploys here."
    deployments: [RuntimeDeployment!]!
  }

  "One logged error on a page — what failed and where, never who."
  type RuntimeHealthErrorSample {
    id: ID!
    message: String!
    name: String
    "The first lines of the stack."
    stack: String
    release: String
    "The path the error happened on (no query string)."
    url: String
    createdAt: String!
  }

  extend type Query {
    "Tech > Runtime Health: errors, crashes, failing pages and API calls, and deploys over the last hours (default 24, 1 to 720)."
    runtimeHealthOverview(hours: Int): RuntimeHealthOverview!
    "The latest 20 errors one app logged on one page in the last hours (default 24)."
    runtimeHealthRouteErrors(source: String!, page: String!, hours: Int): [RuntimeHealthErrorSample!]!
  }
`;
