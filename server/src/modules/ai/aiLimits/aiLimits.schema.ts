import gql from 'graphql-tag';

export const aiLimitsTypeDefs = gql`
  "Whose allowance it is: a person, a channel (mWeb, native, the portals), or one app."
  enum AiLimitScope {
    "One person; the key is their account id."
    USER
    "A whole channel; the key is MWEB, NATIVE, PORTAL, SYSTEM (background work) or OTHER."
    CHANNEL
    "One app or portal; the key is its short name, e.g. crm, marketing, crm-app, mcp-apps (people's own AI apps)."
    APP
  }

  "How often every allowance starts again, on the calendar in the admin time zone."
  enum AiLimitPeriod {
    DAY
    WEEK
    MONTH
  }

  "Where an allowance stands."
  enum AiLimitState {
    "There is room left."
    OK
    "80% or more is used."
    NEAR
    "It is used up: AI calls are refused until it starts again or more is given."
    REACHED
    "An admin switched AI off for it."
    BLOCKED
    "It has no ceiling."
    UNLIMITED
  }

  "Where a request for more usage stands."
  enum AiLimitRequestStatus {
    PENDING
    APPROVED
    REJECTED
  }

  "How long an approved increase lasts."
  enum AiLimitGrantMode {
    "Until the current period ends."
    THIS_PERIOD
    "Every period from now on."
    ALWAYS
  }

  "The rules every AI usage limit is computed from."
  type AiLimitSettings {
    "Off: usage is still counted and shown, and nothing is blocked."
    enabled: Boolean!
    period: AiLimitPeriod!
    "USD a person may use per period when nobody set their own limit."
    default_user_usd: Float!
    "The same in tokens; null means no token ceiling."
    default_user_limit_tokens: Float
    "USD mWeb, the native app and the portals may each use per period by default."
    default_channel_usd: Float!
    "Keys of the AI features that keep running past every limit (safety checks). Their usage still counts."
    exempt_tasks: [String!]!
    "Email AI managers and Super Admins when a limit is reached or more is requested."
    email_admins: Boolean!
    "Email the person when their limit is reached or their request is answered."
    email_users: Boolean!
    "Extra addresses that get every admin alert."
    alert_emails: [String!]!
    updated_by_name: String!
    updated_at: String!
    "When counting started; no usage figure is older."
    started_at: String!
  }

  "One allowance with its owner's name: the ceiling, what is used this period, and where that leaves it."
  type AiLimitAllowance {
    "scope:key"
    id: ID!
    scope: AiLimitScope!
    key: String!
    "The person's, channel's or app's name."
    name: String!
    "The person's email; empty for a channel or an app."
    email: String!
    photo: String!
    "USD for the period, extra included; null means no USD ceiling."
    limit_usd: Float
    "Tokens for the period; null means no token ceiling."
    limit_tokens: Float
    "The part of limit_usd given for this period only."
    bonus_usd: Float!
    used_usd: Float!
    used_tokens: Float!
    "AI calls made this period."
    calls: Int!
    "AI calls refused this period because of this allowance."
    blocked_calls: Int!
    "How much of the tighter ceiling is used, in percent; 0 when there is none."
    percent: Float!
    state: AiLimitState!
    "True when an admin set this limit, false when it follows the default."
    custom: Boolean!
    note: String!
    last_used_at: String
    updated_by_name: String!
    updated_at: String
  }

  type AiLimitAllowancePage {
    rows: [AiLimitAllowance!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "AI work done on people's own AI subscriptions through MCP: no Duncit tokens, no limit."
  type AiSubscriptionTotals {
    calls: Int!
    people: Int!
    "Estimated size of what passed through Duncit's tools, about four characters a token."
    estimated_tokens: Float!
    "What Duncit itself paid for AI calls made by the tools those apps ran."
    duncit_cost_usd: Float!
  }

  "The first screen of AI usage and limits."
  type AiLimitsOverview {
    settings: AiLimitSettings!
    period_start: String!
    "When every allowance starts again."
    resets_at: String!
    used_usd: Float!
    used_tokens: Float!
    calls: Int!
    blocked_calls: Int!
    "mWeb, native, the portals, background work and other, each with its budget."
    channels: [AiLimitAllowance!]!
    "People who used AI this period."
    people_total: Int!
    "People past 80% of their limit."
    people_near: Int!
    "People whose limit is used up."
    people_reached: Int!
    "People an admin switched AI off for."
    people_blocked: Int!
    "The five people who used most."
    top_people: [AiLimitAllowance!]!
    "Requests waiting for an answer."
    pending_requests: Int!
    subscription: AiSubscriptionTotals!
    "Models used this period that have no price: their tokens count, their dollars do not."
    unpriced_models: [String!]!
  }

  "The budgets of the channels and of every app and portal."
  type AiLimitPlaces {
    channels: [AiLimitAllowance!]!
    apps: [AiLimitAllowance!]!
  }

  "An account found by name or email."
  type AiLimitPerson {
    id: ID!
    name: String!
    email: String!
    photo: String!
  }

  "Usage rolled up by one thing: a person, an app, a device, a feature or a model."
  type AiUsageRow {
    key: String!
    "Empty when the row has no name (usage from before this was kept)."
    name: String!
    "A second line: the person's email, or the feature's area."
    detail: String!
    calls: Int!
    "Calls refused before they left: over a limit, or a feature that is off."
    skipped_calls: Int!
    total_tokens: Float!
    cost_usd: Float!
    last_at: String!
  }

  type AiUsagePoint {
    date: String!
    calls: Int!
    total_tokens: Float!
    cost_usd: Float!
  }

  "Who used AI, from which app, on which device and for what, over a range of days."
  type AiUsageReport {
    range_days: Int!
    calls: Int!
    skipped_calls: Int!
    total_tokens: Float!
    cost_usd: Float!
    by_person: [AiUsageRow!]!
    by_channel: [AiUsageRow!]!
    by_app: [AiUsageRow!]!
    by_device: [AiUsageRow!]!
    by_platform: [AiUsageRow!]!
    by_feature: [AiUsageRow!]!
    by_model: [AiUsageRow!]!
    "One point per day, oldest first, with no gaps."
    series: [AiUsagePoint!]!
  }

  "One person's use of one AI app of their own."
  type AiSubscriptionPerson {
    id: ID!
    user_id: ID!
    name: String!
    email: String!
    "The AI app they connected, as it named itself, e.g. Claude."
    client_name: String!
    calls: Int!
    failed_calls: Int!
    "Different Duncit tools it used."
    tools_used: Int!
    estimated_tokens: Float!
    last_at: String!
  }

  type AiSubscriptionBucket {
    key: String!
    name: String!
    calls: Int!
    estimated_tokens: Float!
  }

  type AiSubscriptionPoint {
    date: String!
    calls: Int!
    estimated_tokens: Float!
  }

  "AI work on people's own subscriptions over a range of days."
  type AiSubscriptionReport {
    range_days: Int!
    calls: Int!
    people: Int!
    estimated_tokens: Float!
    "What Duncit itself paid for AI calls made by the tools those apps ran."
    duncit_cost_usd: Float!
    by_person: [AiSubscriptionPerson!]!
    by_client: [AiSubscriptionBucket!]!
    "By area of Duncit the tools belong to."
    by_area: [AiSubscriptionBucket!]!
    series: [AiSubscriptionPoint!]!
  }

  "A person asking for more AI usage, and the answer."
  type AiLimitRequest {
    id: ID!
    user_id: ID!
    user_name: String!
    user_email: String!
    "The allowance that stopped them; approving raises this one."
    scope: AiLimitScope!
    key: String!
    requested_usd: Float!
    reason: String!
    channel: String!
    app: String!
    "The app they asked from."
    app_name: String!
    "The limit as it stood when they asked; null means none."
    limit_usd: Float
    used_usd: Float!
    status: AiLimitRequestStatus!
    granted_usd: Float
    grant_mode: AiLimitGrantMode
    decision_note: String!
    decided_by_name: String!
    decided_at: String
    created_at: String!
  }

  type AiLimitRequestPage {
    rows: [AiLimitRequest!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AiLimitDecision {
    request: AiLimitRequest!
    "True when AI is still refused after the answer: a token limit is also used up, or AI is switched off for them."
    still_stopped: Boolean!
  }

  "The caller's own AI usage."
  type MyAiUsage {
    "Off: nothing is blocked whatever the figures say."
    enabled: Boolean!
    period: AiLimitPeriod!
    period_start: String!
    "When the allowance starts again."
    resets_at: String!
    limit_usd: Float
    limit_tokens: Float
    "The part of limit_usd given for this period only."
    bonus_usd: Float!
    used_usd: Float!
    used_tokens: Float!
    calls: Int!
    percent: Float!
    state: AiLimitState!
    "False when the next AI call would be refused."
    can_use: Boolean!
    "Whose allowance would refuse it; null when none."
    stopped_by: AiLimitScope
    "The channel or app whose budget is used up; empty when it is the caller's own limit."
    stopped_name: String!
    range_days: Int!
    by_feature: [AiUsageRow!]!
    by_app: [AiUsageRow!]!
    by_device: [AiUsageRow!]!
    series: [AiUsagePoint!]!
    "Calls their own AI apps made through MCP this period. These use no Duncit tokens."
    subscription_calls: Int!
    subscription_estimated_tokens: Float!
    pending_request: AiLimitRequest
    "Their latest requests, newest first."
    requests: [AiLimitRequest!]!
  }

  input AiLimitSettingsInput {
    "Off: usage is still counted and shown, and nothing is blocked."
    enabled: Boolean!
    "How often every allowance starts again."
    period: AiLimitPeriod!
    "USD a person may use per period when nobody set their own limit."
    default_user_usd: Float!
    "The same in tokens; leave out for no token ceiling."
    default_user_limit_tokens: Float
    "USD mWeb, the native app and the portals may each use per period by default."
    default_channel_usd: Float!
    "Keys of the AI features that keep running past every limit (read them with openAiTaskCatalogue)."
    exempt_tasks: [String!]!
    "Email AI managers and Super Admins when a limit is reached or more is requested."
    email_admins: Boolean!
    "Email the person when their limit is reached or their request is answered."
    email_users: Boolean!
    "Extra addresses that get every admin alert, 20 at most."
    alert_emails: [String!]!
  }

  input AiLimitInput {
    "Whose limit it is."
    scope: AiLimitScope!
    "The account id, the channel (MWEB, NATIVE, PORTAL, SYSTEM, OTHER) or the app key."
    key: String!
    "USD per period, 0 to 100000; leave out to follow the default."
    limit_usd: Float
    "Tokens per period; leave out to follow the default. Whichever of the two is used up first stops AI."
    limit_tokens: Float
    "True for no ceiling at all; the two amounts are then ignored."
    unlimited: Boolean
    "Why, shown to the other admins. 300 characters at most."
    note: String
  }

  input AiLimitRequestInput {
    "How much more is needed, in USD."
    amount_usd: Float!
    "What it is needed for, 10 to 500 characters."
    reason: String!
  }

  input AiLimitDecisionInput {
    "True to approve, false to decline."
    approve: Boolean!
    "USD to give, when it is not the amount asked for."
    amount_usd: Float
    "How long it lasts; until the period ends when left out."
    mode: AiLimitGrantMode
    "A note to the person, 300 characters at most. Required when declining."
    note: String
  }

  extend type Query {
    "AI usage and limits at a glance: the budgets, who is near or over, what waits for an answer, and what ran on people's own subscriptions."
    aiLimitsOverview: AiLimitsOverview!
    "The rules every AI usage limit is computed from."
    aiLimitSettings: AiLimitSettings!
    "The AI budgets of mWeb, native, the portals and every single app, with this period's usage."
    aiLimitPlaces: AiLimitPlaces!
    "Everybody who used AI this period or has a limit of their own, with what they used. Sort by percent or used_usd; filter by state."
    aiLimitPeopleTable(query: TableQueryInput): AiLimitAllowancePage!
    "One person's, channel's or app's AI allowance right now."
    aiLimitAllowance(
      "Whose allowance to read."
      scope: AiLimitScope!
      "The account id, channel or app key."
      key: String!
    ): AiLimitAllowance!
    "Find an active account to set an AI limit for, by name or email. Ten matches at most; type two letters or more."
    aiLimitFindPeople(search: String!): [AiLimitPerson!]!
    "AI usage history by person, app, device, feature and model, with a day-by-day series."
    aiUsageReport(
      "Days back from now, 1 to 90; 30 when left out."
      range_days: Int
      "Only this person's usage."
      user_id: ID
      "Only this channel's usage: MWEB, NATIVE, PORTAL, SYSTEM or OTHER."
      channel: String
      "Only this app's usage, e.g. crm."
      app: String
    ): AiUsageReport!
    "AI work people did on their own AI subscriptions (Claude, ChatGPT …) through MCP. It uses no Duncit tokens and no limit applies."
    aiSubscriptionReport(
      "Days back from now, 1 to 90; 30 when left out."
      range_days: Int
    ): AiSubscriptionReport!
    "Requests for more AI usage, newest first. Filter by status PENDING for the ones waiting."
    aiLimitRequestsTable(query: TableQueryInput): AiLimitRequestPage!
    "Your own AI usage: what is left, when it starts again, what it went on, and your requests for more."
    myAiUsage(
      "Days of history, 1 to 90; 30 when left out."
      range_days: Int
    ): MyAiUsage!
    "Whether an admin switched AI off for you, or for the app you are in. The apps draw their AI controls from it."
    myAiSwitchedOff: Boolean!
  }

  extend type Mutation {
    "Change the AI usage limit rules: on or off, the period, the defaults, the features that are never stopped and who gets the emails."
    updateAiLimitSettings(input: AiLimitSettingsInput!): AiLimitSettings!
    "Set the AI limit of one person, channel or app, in USD, in tokens or with no ceiling. Nobody but a Super Admin can change their own."
    setAiLimit(input: AiLimitInput!): AiLimitAllowance!
    "Give one person, channel or app extra AI usage until the current period ends."
    addAiLimitExtra(
      "Whose allowance."
      scope: AiLimitScope!
      "The account id, channel or app key."
      key: String!
      "USD to add for this period."
      amount_usd: Float!
      "Why, shown to the other admins. 300 characters at most."
      note: String
    ): AiLimitAllowance!
    "Switch AI off, or back on, for one person, channel or app, whatever is left of their limit."
    setAiLimitBlocked(
      "Whose AI to switch."
      scope: AiLimitScope!
      "The account id, channel or app key."
      key: String!
      "True switches AI off, false back on."
      blocked: Boolean!
      "Why, shown to the other admins. 300 characters at most."
      note: String
    ): AiLimitAllowance!
    "Put one AI limit back to the default: its own limit, extra and block are removed."
    resetAiLimit(
      "Whose limit."
      scope: AiLimitScope!
      "The account id, channel or app key."
      key: String!
    ): AiLimitAllowance!
    "Approve or decline a request for more AI usage. Approving gives the room at once and emails the person."
    decideAiLimitRequest(
      "The request."
      id: ID!
      "The answer."
      input: AiLimitDecisionInput!
    ): AiLimitDecision!
    "Ask the admins for more AI usage. One request can wait at a time; the admins are emailed."
    requestMoreAiUsage(input: AiLimitRequestInput!): AiLimitRequest!
  }
`;
