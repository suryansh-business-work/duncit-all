export const venuePlanRequestTypeDefs = /* GraphQL */ `
  "How far the venues team has taken a plan request."
  enum VenuePlanRequestStatus {
    NEW
    CONTACTED
    CONVERTED
    NOT_INTERESTED
  }

  "Where a plan request came from. Only the duncit.com form today."
  enum VenuePlanRequestSource {
    WEBSITE
  }

  "A visitor's request to buy a venue plan from duncit.com (Contact for purchase)."
  input SubmitVenuePlanRequestInput {
    "A paid plan: BASIC, SMART or AI_SMART_PLUS. FREE is refused, as there is nothing to buy."
    plan: VenuePlanKey!
    "2 to 80 characters."
    name: String!
    "A valid email address, up to 254 characters. The confirmation is sent here."
    email: String!
    "Only +91."
    phone_extension: String!
    "A 10-digit Indian mobile number."
    phone_number: String!
    "What the visitor wants to know, 10 to 1000 characters."
    description: String!
    "Human check, required only when nobody is signed in. See the captchaChallenge query."
    captcha_token: String
    captcha_answer: String
  }

  type SubmitVenuePlanRequestResult {
    ok: Boolean!
    "A note for the visitor from the server. Null today: the website shows its own thank-you."
    message: String
  }

  "A request to buy a venue plan, sent from duncit.com/solutions/plans."
  type VenuePlanRequest {
    id: ID!
    plan: VenuePlanKey!
    name: String!
    email: String!
    phone_extension: String!
    phone_number: String!
    "What the visitor wrote about their venue."
    description: String!
    source: VenuePlanRequestSource!
    status: VenuePlanRequestStatus!
    "The venues team's own note; empty until somebody writes one."
    note: String!
    created_at: String!
    updated_at: String!
  }

  type VenuePlanRequestTablePage {
    rows: [VenuePlanRequest!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type VenuePlanRequestStatusCount {
    status: VenuePlanRequestStatus!
    count: Int!
  }

  type VenuePlanRequestSummary {
    total: Int!
    by_status: [VenuePlanRequestStatusCount!]!
  }

  input VenuePlanRequestStatusInput {
    id: ID!
    status: VenuePlanRequestStatus!
    "Up to 1000 characters. Left out, the saved note stays."
    note: String
  }

  extend type Query {
    "Venues console: every plan request from duncit.com, newest first, with search (name, email, mobile), sort and filters (status, plan, date)."
    venuePlanRequestsTable(query: TableQueryInput): VenuePlanRequestTablePage!
    "Venues console: how many plan requests there are, in all and by status."
    venuePlanRequestSummary: VenuePlanRequestSummary!
  }

  extend type Mutation {
    "Public, captcha-gated when signed out. The Contact for purchase form on duncit.com/solutions/plans: saves the request, tells the venues team on Slack and emails the visitor a confirmation."
    submitVenuePlanRequest(input: SubmitVenuePlanRequestInput!): SubmitVenuePlanRequestResult!
    "Venues console: move a plan request along (contacted, converted, not interested) with an optional note."
    setVenuePlanRequestStatus(input: VenuePlanRequestStatusInput!): VenuePlanRequest!
  }
`;
