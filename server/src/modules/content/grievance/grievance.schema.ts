export const grievanceTypeDefs = /* GraphQL */ `
  enum GrievanceStatus {
    RECEIVED
    IN_REVIEW
    RESOLVED
    REJECTED
  }

  "Which surface the grievance was raised from."
  enum GrievanceSource {
    APP
    WEBSITE
    PORTAL
    "Arrived in a mailbox connected under Mail Automation."
    EMAIL
  }

  type GrievanceTicket {
    id: ID!
    "Permanent, globally unique handle (GRV-000001). Never edited, never reused."
    grievance_no: String!
    source: GrievanceSource!
    name: String!
    email: String!
    phone: String!
    "Optional — a grievance is answerable without a postal address."
    address: String!
    "The support ticket this grievance follows (ST-/CB-/CH-/SOS-), when there is one. Never a condition."
    support_ticket_ref: String!
    subject: String!
    description: String!
    status: GrievanceStatus!
    "What was decided and why. Emailed to the complainant when the grievance closes."
    resolution: String!
    resolved_at: String
    "When the acknowledgement, with a copy of the grievance, was emailed."
    acknowledged_at: String
    "The 48-hour limit for that acknowledgement."
    acknowledge_due_at: String!
    "The limit for deciding it."
    redress_due_at: String!
    "Everything that happened to it, oldest first. Empty on a grievance from before this was kept."
    history: [GrievanceEvent!]!
    handled_by_name: String!
    created_at: String!
    updated_at: String!
  }

  "One step in a grievance's life. Appended, never edited."
  type GrievanceEvent {
    status: GrievanceStatus!
    note: String!
    by_name: String!
    at: String!
  }

  "What a complainant may read about their own grievance."
  type GrievanceTrack {
    grievance_no: String!
    subject: String!
    status: GrievanceStatus!
    "The answer; blank until the grievance is closed."
    resolution: String!
    created_at: String!
    acknowledged_at: String
    redress_due_at: String!
    resolved_at: String
  }

  type GrievanceTicketTablePage {
    rows: [GrievanceTicket!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type GrievanceStatusCount {
    status: GrievanceStatus!
    count: Int!
  }

  type GrievanceStats {
    total: Int!
    "Open grievances past their time limit."
    overdue: Int!
    by_status: [GrievanceStatusCount!]!
  }

  """
  The Grievance Officer Duncit publishes.

  Readable by anyone — publishing these details is the whole purpose of the
  record, so the app, the website and the acknowledgement email all quote the
  same one instead of keeping copies.
  """
  type GrievanceOfficer {
    name: String!
    "Their post, e.g. Grievance Officer."
    designation: String!
    email: String!
    phone: String!
    "Optional."
    address: String!
    updated_at: String
  }

  input SubmitGrievanceInput {
    name: String!
    email: String!
    phone: String!
    address: String
    "The support ticket this follows, when there is one. Never required."
    support_ticket_ref: String
    subject: String!
    description: String!
    source: GrievanceSource
    "Human check, required only when nobody is signed in. See the captchaChallenge query."
    captcha_token: String
    captcha_answer: String
  }

  input UpdateGrievanceStatusInput {
    status: GrievanceStatus
    "Required to resolve or reject: it is emailed to the complainant as the answer."
    resolution: String
  }

  input SaveGrievanceOfficerInput {
    name: String!
    designation: String
    email: String!
    phone: String!
    address: String
  }

  extend type Query {
    grievanceTicketsTable(query: TableQueryInput): GrievanceTicketTablePage!
    grievanceTicket(id: ID!): GrievanceTicket
    grievanceStats: GrievanceStats!
    "Public: the officer the app and website publish."
    grievanceOfficer: GrievanceOfficer!
    """
    Where a grievance stands, for whoever holds its number and the email it was
    raised with. Null when the pair does not match.
    """
    trackGrievance(grievance_no: String!, email: String!): GrievanceTrack
    "The signed-in person's own grievances, newest first."
    myGrievances: [GrievanceTrack!]!
  }

  extend type Mutation {
    """
    Raise a grievance.

    Deliberately open: someone with a grievance about Duncit may have already
    deleted their account, so requiring one would close the only door they have.
    """
    submitGrievance(input: SubmitGrievanceInput!): GrievanceTicket!
    updateGrievanceStatus(id: ID!, input: UpdateGrievanceStatusInput!): GrievanceTicket!
    saveGrievanceOfficer(input: SaveGrievanceOfficerInput!): GrievanceOfficer!
    "One-time repair: give an id to any grievance that has none."
    backfillGrievanceIds: EntityIdBackfillResult!
  }
`;
