import gql from 'graphql-tag';

export const leadDashboardTypeDefs = gql`
  "How the trend is drawn: a point per day, per week (from Monday) or per month."
  enum CrmLeadsDashboardBucket {
    DAY
    WEEK
    MONTH
  }

  input CrmLeadsDashboardInput {
    "Leave out for every lead type added together."
    entity_type: CrmEntityType
    "Leads created on or after this day, yyyy-MM-dd in the admin's time zone."
    from: String
    "Leads created on or before this day, yyyy-MM-dd."
    to: String
    assigned_user_id: ID
    lead_source: String
    city: String
    "Low, Medium or High."
    priority: String
  }

  "A count under a key. __none is leads with no value, __other the rest past the top ten."
  type CrmLeadsDashboardSlice {
    key: String!
    count: Int!
  }

  "Leads standing on a stage now. A status that is no longer a stage is NEUTRAL and OPEN."
  type CrmLeadsDashboardStage {
    name: String!
    tone: CrmLeadStageTone!
    outcome: CrmLeadStageOutcome!
    count: Int!
  }

  type CrmLeadsDashboardTotals {
    total: Int!
    open: Int!
    won: Int!
    lost: Int!
    "Won leads out of all leads (0-1); null with no leads."
    conversion_rate: Float
    "Won leads out of the closed ones, won and lost (0-1); null when none is closed."
    win_rate: Float
    "Open leads with nobody assigned."
    unassigned: Int!
    "Open leads of High priority."
    high_priority: Int!
    "Open leads whose follow-up date has passed."
    overdue_follow_ups: Int!
    "Leads with a Lead Quality Score."
    scored: Int!
    "Leads the score marks QUALIFIED."
    qualified: Int!
    avg_quality_score: Float
  }

  type CrmLeadsDashboardType {
    entity_type: CrmEntityType!
    total: Int!
    open: Int!
    won: Int!
    lost: Int!
    conversion_rate: Float
    avg_quality_score: Float
  }

  type CrmLeadsDashboardTypeCount {
    entity_type: CrmEntityType!
    count: Int!
  }

  "Leads added in one period, named by its first day (yyyy-MM-dd); won counts those of them on the Won stage now."
  type CrmLeadsDashboardPoint {
    period: String!
    total: Int!
    won: Int!
    by_type: [CrmLeadsDashboardTypeCount!]!
  }

  "Leads with at least one contact phone or email, an Instagram link or a website."
  type CrmLeadsDashboardContact {
    with_phone: Int!
    with_email: Int!
    with_instagram: Int!
    with_website: Int!
  }

  "A CRM team member's leads; leads that only name an owner in older free text are filed under that text."
  type CrmLeadsDashboardOwner {
    id: ID!
    name: String!
    total: Int!
    open: Int!
    won: Int!
    overdue: Int!
  }

  "WhatsApp leads (CRM > Leads > User Leads), counted with the date and city filters."
  type CrmLeadsDashboardWhatsapp {
    total: Int!
    replied: Int!
    converted: Int!
    not_interested: Int!
    by_stage: [CrmLeadsDashboardSlice!]!
  }

  type CrmLeadsDashboard {
    entity_type: CrmEntityType
    "Every CRM lead plus the WhatsApp leads, when they are counted."
    grand_total: Int!
    totals: CrmLeadsDashboardTotals!
    "Null when a lead type, an assignee, a source or a priority is picked: WhatsApp leads carry none of them."
    whatsapp: CrmLeadsDashboardWhatsapp
    by_type: [CrmLeadsDashboardType!]!
    trend_bucket: CrmLeadsDashboardBucket!
    trend: [CrmLeadsDashboardPoint!]!
    stages: [CrmLeadsDashboardStage!]!
    "High, Medium, Low, any other stored value, then __none."
    priorities: [CrmLeadsDashboardSlice!]!
    sources: [CrmLeadsDashboardSlice!]!
    cities: [CrmLeadsDashboardSlice!]!
    "B0 (score 0-19) to B4 (80-100), then UNSCORED."
    quality_bands: [CrmLeadsDashboardSlice!]!
    "Open leads: OVERDUE, TODAY, UPCOMING, NONE (no follow-up date)."
    follow_ups: [CrmLeadsDashboardSlice!]!
    "Open leads by days since added: D0_7, D8_30, D31_90, D90_PLUS."
    ages: [CrmLeadsDashboardSlice!]!
    contact: CrmLeadsDashboardContact!
    "The top ten by leads."
    owners: [CrmLeadsDashboardOwner!]!
    generated_at: String!
  }

  input CrmMyActivityInput {
    "The first day counted, yyyy-MM-dd in the admin's time zone."
    from: String!
    "The last day counted, yyyy-MM-dd; at most two years after from."
    to: String!
  }

  "What the signed-in person did in one period, named by its first day (yyyy-MM-dd)."
  type CrmMyActivityPoint {
    period: String!
    calls: Int!
    status_changes: Int!
    manual_logs: Int!
  }

  "The signed-in person's own CRM work in a window of days: calls placed, lead stages moved, manual logs written, edited or deleted."
  type CrmMyActivity {
    from: String!
    to: String!
    "DAY up to two months, MONTH past that."
    bucket: CrmLeadsDashboardBucket!
    "Outbound calls placed: portal, AI and the phone's own SIM."
    calls: Int!
    "Different phone numbers called."
    people_called: Int!
    "Times a lead was moved to another stage."
    status_changes: Int!
    "Manual logs added, edited and deleted, added together."
    manual_logs: Int!
    manual_logs_added: Int!
    manual_logs_edited: Int!
    manual_logs_deleted: Int!
    trend: [CrmMyActivityPoint!]!
    generated_at: String!
  }

  extend type Query {
    "The CRM Leads Dashboard: total leads of every type (WhatsApp leads included) and how they break down."
    crmLeadsDashboard(input: CrmLeadsDashboardInput): CrmLeadsDashboard!
    "CRM home, Your recent activity: the signed-in person's calls, stage changes and manual logs in a window of days."
    crmMyActivity(input: CrmMyActivityInput!): CrmMyActivity!
  }
`;
