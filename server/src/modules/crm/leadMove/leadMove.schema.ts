import gql from 'graphql-tag';

/** CRM › Tools › Move leads (portal and app): move CRM leads from one lead type to another. */
export const leadMoveTypeDefs = gql`
  "How one lead came out of a move. SKIPPED: it was already of the target type."
  enum CrmLeadMoveOutcome {
    MOVED
    SKIPPED
    FAILED
  }

  "A lead offered for moving: enough to pick it, and no contact details."
  type CrmLeadToMove {
    id: ID!
    entity_type: CrmEntityType!
    name: String!
    city: String!
    area: String!
    lead_status: String!
    assigned_to: String!
    "The Lead Quality Score out of 100; null until the lead is scored."
    quality_score: Float
    created_at: String
  }

  type CrmLeadsToMovePage {
    total: Int!
    page: Int!
    page_size: Int!
    rows: [CrmLeadToMove!]!
  }

  input CrmLeadMoveInput {
    "The lead type the leads are now."
    from: CrmEntityType!
    "The lead type they become. Must differ from from."
    to: CrmEntityType!
    "1 to 100 ids of leads of the from type."
    lead_ids: [ID!]!
    "Why they are moving (300 characters at most); written into each moved lead's notes."
    reason: String
  }

  type CrmLeadMoveRow {
    lead_id: ID!
    name: String!
    outcome: CrmLeadMoveOutcome!
    "Why it was skipped or failed; empty when it moved."
    reason: String!
    "Fields the target type has no place for, written into the moved lead's notes."
    carried_fields: [String!]!
  }

  type CrmLeadMoveResult {
    from: CrmEntityType!
    to: CrmEntityType!
    moved: Int!
    skipped: Int!
    failed: Int!
    rows: [CrmLeadMoveRow!]!
  }

  extend type Query {
    "The leads of one type to pick from in Move leads: search (name, city, phone, email), sort, filter and page like the CRM listings."
    crmLeadsToMove(entity_type: CrmEntityType!, query: TableQueryInput): CrmLeadsToMovePage!
  }

  extend type Mutation {
    "Move CRM leads to another lead type (e.g. a host filed under venue leads becomes a host lead). Each lead keeps its id, contacts, status, owner, activity, call and email logs, reminders, audience lists, campaign messages, media and Ask AI threads; fields the target type has no place for are written into its notes, and its quality score is worked out again under the target type's model. Each lead moves in its own transaction, so one failure leaves the others moved."
    moveCrmLeads(input: CrmLeadMoveInput!): CrmLeadMoveResult!
  }
`;
