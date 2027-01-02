export const storeLegalTypeDefs = /* GraphQL */ `
  "What a pet-store complaint is about."
  enum StoreGrievanceCategory {
    DELIVERY
    DAMAGED_OR_WRONG
    QUALITY_OR_EXPIRY
    RETURN_OR_REFUND
    PRICE_OR_PAYMENT
    PRIVACY
    OTHER
  }

  enum StoreGrievanceStatus {
    RECEIVED
    IN_REVIEW
    RESOLVED
    REJECTED
  }

  "The pet store's own Grievance Officer. Not Duncit's."
  type StoreGrievanceOfficer {
    name: String!
    designation: String!
    email: String!
    phone: String!
    address: String!
  }

  """
  The business behind the pet store, as the law wants it published. Readable by
  anyone. A field nobody has filled in is blank, never guessed.
  """
  type StoreLegalInfo {
    legal_name: String!
    entity_type: String!
    "CIN, LLPIN, Udyam or shop registration number."
    registration_no: String!
    "Blank while it is not GST registered."
    gstin: String!
    registered_address: String!
    business_address: String!
    support_email: String!
    support_phone: String!
    officer: StoreGrievanceOfficer!
    dark_pattern_audit: StoreDarkPatternAudit!
    updated_at: String
  }

  "The yearly self-audit for dark patterns the E-Commerce Rules ask for."
  type StoreDarkPatternAudit {
    "yyyy-MM-dd; blank until an audit is recorded."
    audited_on: String!
    certified_by: String!
    "True for a year from the day of the audit. Only then does the store show the certificate."
    current: Boolean!
  }

  input StoreDarkPatternAuditInput {
    "yyyy-MM-dd, not in the future."
    audited_on: String!
    "Name and designation of the person who signs that the store is free of dark patterns."
    certified_by: String!
  }

  type StoreGrievanceEvent {
    status: StoreGrievanceStatus!
    note: String!
    by_name: String!
    at: String!
  }

  "One complaint or dispute raised with the pet store (SGR-000001)."
  type StoreGrievance {
    id: ID!
    grievance_no: String!
    category: StoreGrievanceCategory!
    "The order it is about, as the shopper typed it. Blank when it is not about one."
    order_no: String!
    name: String!
    email: String!
    phone: String!
    subject: String!
    description: String!
    status: StoreGrievanceStatus!
    "What was decided and why. Emailed to the shopper when the complaint closes."
    resolution: String!
    resolved_at: String
    handled_by_name: String!
    acknowledged_at: String
    "The 48-hour limit for the acknowledgement."
    acknowledge_due_at: String!
    "The limit for deciding it."
    redress_due_at: String!
    history: [StoreGrievanceEvent!]!
    created_at: String!
    updated_at: String!
  }

  "What a shopper may read about their own complaint."
  type StoreGrievanceTrack {
    grievance_no: String!
    subject: String!
    status: StoreGrievanceStatus!
    "The answer; blank until the complaint is closed."
    resolution: String!
    created_at: String!
    acknowledged_at: String
    redress_due_at: String!
    resolved_at: String
  }

  type StoreGrievanceTablePage {
    rows: [StoreGrievance!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreGrievanceStatusCount {
    status: StoreGrievanceStatus!
    count: Int!
  }

  type StoreGrievanceStats {
    total: Int!
    "Open complaints past their time limit."
    overdue: Int!
    by_status: [StoreGrievanceStatusCount!]!
  }

  input StoreSubmitGrievanceInput {
    category: StoreGrievanceCategory!
    "Optional: a complaint need not be about an order."
    order_no: String
    name: String!
    email: String!
    phone: String!
    subject: String!
    description: String!
    "Human check, required only when nobody is signed in. See the captchaChallenge query."
    captcha_token: String
    captcha_answer: String
  }

  input StoreUpdateGrievanceInput {
    status: StoreGrievanceStatus
    "Required to resolve or reject: it is emailed to the shopper as the answer."
    resolution: String
  }

  input StoreLegalInfoInput {
    legal_name: String!
    entity_type: String
    registration_no: String
    gstin: String
    registered_address: String!
    business_address: String
    support_email: String!
    support_phone: String!
  }

  input StoreGrievanceOfficerInput {
    name: String!
    designation: String
    email: String!
    phone: String!
    address: String
  }

  extend type Query {
    "Public: who runs the pet store and who answers its complaints."
    storeLegalInfo: StoreLegalInfo!
    """
    Where a store complaint stands, for whoever holds its number and the email
    it was raised with. Null when the pair does not match.
    """
    storeTrackGrievance(grievance_no: String!, email: String!): StoreGrievanceTrack
    "The signed-in shopper's own complaints, newest first."
    storeMyGrievances: [StoreGrievanceTrack!]!
    storeGrievancesTable(query: TableQueryInput): StoreGrievanceTablePage!
    storeGrievance(id: ID!): StoreGrievance
    storeGrievanceStats: StoreGrievanceStats!
  }

  extend type Mutation {
    "Raise a complaint with the pet store. Open: a guest who bought once may complain too."
    storeSubmitGrievance(input: StoreSubmitGrievanceInput!): StoreGrievanceTrack!
    storeUpdateGrievance(id: ID!, input: StoreUpdateGrievanceInput!): StoreGrievance!
    storeSaveLegalInfo(input: StoreLegalInfoInput!): StoreLegalInfo!
    storeSaveGrievanceOfficer(input: StoreGrievanceOfficerInput!): StoreLegalInfo!
    storeSaveDarkPatternAudit(input: StoreDarkPatternAuditInput!): StoreLegalInfo!
  }
`;
