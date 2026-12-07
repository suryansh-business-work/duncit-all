import gql from 'graphql-tag';

export const leadStageTypeDefs = gql`
  "OPEN stages are worked; the single WON stage is the goal; LOST stages close a lead without a win."
  enum CrmLeadStageOutcome {
    OPEN
    WON
    LOST
  }

  "The half of the funnel a stage is drawn in."
  enum CrmLeadStagePhase {
    MARKETING
    SALES
  }

  "Design-system colour a stage is drawn in."
  enum CrmLeadStageTone {
    PRIMARY
    INFO
    ACCENT
    SECONDARY
    WARNING
    SUCCESS
    ERROR
    NEUTRAL
  }

  enum CrmLeadFunnelActionPriority {
    HIGH
    MEDIUM
    LOW
  }

  "One stage of a lead type's pipeline. A lead's lead_status holds the stage's name."
  type CrmLeadStage {
    id: ID!
    entity_type: CrmEntityType!
    name: String!
    description: String!
    "What has to be true before a lead moves on — for the team and for the AI."
    exit_criteria: String!
    tone: CrmLeadStageTone!
    phase: CrmLeadStagePhase!
    outcome: CrmLeadStageOutcome!
    "Chance (0-100) that a lead in this stage is won; WON is 100 and LOST 0."
    probability: Int!
    "Days a lead may stay before it counts as stale; null for no limit."
    target_days: Int
    sort_order: Int!
    "Leads in this stage now."
    lead_count: Int!
  }

  "A suggested stage; id is set when it keeps an existing stage."
  type CrmLeadStageDraft {
    id: ID
    name: String!
    description: String!
    exit_criteria: String!
    tone: CrmLeadStageTone!
    phase: CrmLeadStagePhase!
    outcome: CrmLeadStageOutcome!
    probability: Int!
    target_days: Int
  }

  type CrmLeadStageSuggestion {
    stages: [CrmLeadStageDraft!]!
    reason: String!
  }

  input CrmLeadStageInput {
    "Leave out for a new stage."
    id: ID
    name: String!
    description: String
    exit_criteria: String
    tone: CrmLeadStageTone!
    phase: CrmLeadStagePhase!
    outcome: CrmLeadStageOutcome!
    probability: Int
    target_days: Int
  }

  input CrmLeadStageReassignInput {
    "A removed stage's name."
    from: String!
    "The stage (in the new list) its leads move to."
    to: String!
  }

  input SaveCrmLeadStagesInput {
    entity_type: CrmEntityType!
    "The whole list in funnel order; a stage left out is removed."
    stages: [CrmLeadStageInput!]!
    reassign: [CrmLeadStageReassignInput!]
  }

  input CrmLeadFunnelInput {
    "Leave out for every lead type folded into one funnel."
    entity_type: CrmEntityType
    "Leads created on or after this day, yyyy-MM-dd in the admin's time zone."
    from: String
    "Leads created on or before this day, yyyy-MM-dd."
    to: String
    assigned_user_id: ID
    lead_source: String
    city: String
  }

  type CrmLeadFunnelStage {
    id: ID!
    name: String!
    tone: CrmLeadStageTone!
    phase: CrmLeadStagePhase!
    outcome: CrmLeadStageOutcome!
    probability: Int!
    target_days: Int
    "Leads in this stage now."
    current: Int!
    "Leads that got at least this far."
    reached: Int!
    conversion_from_previous: Float
    conversion_from_top: Float
    drop_off: Int!
    "Lost leads whose last open stage was this one."
    lost_here: Int!
    "Leads in this stage longer than target_days."
    stale: Int!
    avg_days_in_stage: Float
  }

  type CrmLeadFunnelLost {
    name: String!
    tone: CrmLeadStageTone!
    count: Int!
  }

  type CrmLeadFunnelTotals {
    leads: Int!
    open: Int!
    won: Int!
    lost: Int!
    "Leads whose status is no longer one of the stages."
    unstaged: Int!
    stale: Int!
    win_rate: Float
    conversion_rate: Float
    "Sum of the win chance of every open lead."
    expected_wins: Float!
    avg_days_to_win: Float
  }

  type CrmLeadFunnelTypeSummary {
    entity_type: CrmEntityType!
    leads: Int!
    open: Int!
    won: Int!
    lost: Int!
    conversion_rate: Float
    truncated: Boolean!
  }

  type CrmLeadFunnel {
    entity_type: CrmEntityType
    stages: [CrmLeadFunnelStage!]!
    lost: [CrmLeadFunnelLost!]!
    totals: CrmLeadFunnelTotals!
    "The step with the lowest conversion among those with at least 5 leads arriving."
    bottleneck: String
    by_type: [CrmLeadFunnelTypeSummary!]!
    "True when a lead type had more leads than one funnel reads."
    truncated: Boolean!
    generated_at: String!
  }

  type CrmLeadFunnelAction {
    title: String!
    detail: String!
    stage: String
    priority: CrmLeadFunnelActionPriority!
  }

  type CrmLeadFunnelInsight {
    summary: String!
    bottleneck: String
    actions: [CrmLeadFunnelAction!]!
    risks: [String!]!
    generated_at: String!
  }

  "A stage of the lead's pipeline, and whether the lead may be moved to it."
  type CrmLeadStatusChoice {
    name: String!
    outcome: CrmLeadStageOutcome!
    "False for a stage before the one the lead is in: a lead only moves forward."
    allowed: Boolean!
  }

  "One lead's status and the stages of its pipeline, in funnel order."
  type CrmLeadStatusState {
    entity_type: CrmEntityType!
    id: ID!
    lead_status: String!
    stages: [CrmLeadStatusChoice!]!
  }

  extend type Query {
    "A lead type's stages in funnel order, with how many leads sit in each."
    crmLeadStages(entity_type: CrmEntityType!): [CrmLeadStage!]!
    "One lead's status and the stages it may move to (forward only)."
    crmLeadStatus(entity_type: CrmEntityType!, id: ID!): CrmLeadStatusState!
    "The CRM Leads Funnel: how far leads get through the stages, where they stall and where they are lost."
    crmLeadFunnel(input: CrmLeadFunnelInput): CrmLeadFunnel!
  }

  extend type Mutation {
    "Replaces a lead type's stage list; leads of renamed stages follow, leads of removed stages move as reassign says."
    saveCrmLeadStages(input: SaveCrmLeadStagesInput!): [CrmLeadStage!]!
    "Moves one lead to another stage of its pipeline. Forward only: a stage before the lead's own is refused."
    setCrmLeadStatus(entity_type: CrmEntityType!, id: ID!, lead_status: String!): CrmLeadStatusState!
    "AI reading of the funnel: summary, bottleneck and next actions. Nothing is changed."
    crmLeadFunnelInsights(input: CrmLeadFunnelInput): CrmLeadFunnelInsight!
    "AI-suggested stage list for a lead type. Nothing is saved; review it and save with saveCrmLeadStages."
    suggestCrmLeadStages(entity_type: CrmEntityType!, goal: String): CrmLeadStageSuggestion!
  }
`;
