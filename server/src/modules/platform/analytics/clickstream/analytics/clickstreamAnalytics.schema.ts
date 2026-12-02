/**
 * Clickstream & Behaviour › Overview, Activity Explorer, Funnels & Intelligence.
 * Every answer is aggregated and paged in the database; none carries raw
 * event content beyond the fields listed here.
 */
export const clickstreamAnalyticsTypeDefs = /* GraphQL */ `
  "What a Clickstream read covers. Leave everything out for the last 30 days, everybody."
  input ClickstreamFilterInput {
    days: Int
    from: String
    to: String
    "android, ios, web, mweb, crm_android or crm_ios."
    platform: String
    app_version: String
    user_id: ID
    session_id: String
    screen_name: String
    component_id: String
    event_names: [String!]
    "VISIBILITY, INTERACTION, SCROLL, NAVIGATION, FORM, SEARCH, LIFECYCLE, FRUSTRATION, PERFORMANCE or BUSINESS."
    category: String
    entity_type: String
    entity_id: String
    campaign_id: String
  }

  type ClickstreamPeriod {
    from: String!
    to: String!
    granularity: String!
  }

  type ClickstreamCount {
    key: String!
    count: Int!
  }

  type ClickstreamOverview {
    period: ClickstreamPeriod!
    total_events: Int!
    active_users: Int!
    total_sessions: Int!
    avg_session_duration_ms: Int!
    platform_distribution: [ClickstreamCount!]!
    top_screens: [ClickstreamCount!]!
    top_components: [ClickstreamCount!]!
    "Members active in the period who joined a pod or paid (server records)."
    converted_members: Int!
    conversion_rate: Float!
    "Sessions that never got past their first screen."
    drop_off_rate: Float!
    frustration_events: Int!
  }

  type ClickstreamEvent {
    id: ID!
    event_name: String!
    category: String!
    occurred_at: String!
    user_id: ID
    session_id: String!
    platform: String!
    app_version: String!
    screen_name: String!
    previous_screen: String!
    component_id: String!
    component_type: String!
    label: String!
    duration_ms: Int
    x: Float
    y: Float
    scroll_depth: Float
    visibility_pct: Float
    entity_type: String
    entity_id: String
    list_position: Int
    campaign_id: String
    action_status: String
    error_code: String
    sequence: Int
    properties_json: String!
  }

  type ClickstreamEventPage {
    period: ClickstreamPeriod!
    page: Int!
    page_size: Int!
    total: Int!
    events: [ClickstreamEvent!]!
  }

  type ClickstreamLiveActivity {
    since: String!
    active_sessions: Int!
    events: [ClickstreamEvent!]!
  }

  type ClickstreamActivityBucket {
    bucket: String!
    total: Int!
    by_category: [ClickstreamCount!]!
  }

  type ClickstreamGlobalActivity {
    period: ClickstreamPeriod!
    granularity: String!
    buckets: [ClickstreamActivityBucket!]!
  }

  type ClickstreamUserActivity {
    period: ClickstreamPeriod!
    total_events: Int!
    sessions: Int!
    first_at: String
    last_at: String
    by_event: [ClickstreamCount!]!
    events: [ClickstreamEvent!]!
  }

  type ClickstreamJourneyStep {
    screen: String!
    event_name: String!
    at: String!
    duration_ms: Int
  }

  type ClickstreamJourneySession {
    session_id: String!
    platform: String!
    started_at: String!
    ended_at: String!
    steps: [ClickstreamJourneyStep!]!
    truncated: Boolean!
  }

  type ClickstreamTransition {
    from: String!
    to: String!
    count: Int!
  }

  type ClickstreamJourney {
    period: ClickstreamPeriod!
    "One person's sessions, newest first (when user_id is given)."
    sessions: [ClickstreamJourneySession!]!
    "The most common screen-to-screen moves."
    transitions: [ClickstreamTransition!]!
    exit_screens: [ClickstreamCount!]!
  }

  type ClickstreamInterestCategory {
    key: String!
    score: Int!
    events: Int!
  }

  type ClickstreamInterestEntity {
    entity_type: String!
    entity_id: String!
    score: Int!
    events: Int!
  }

  type ClickstreamInterests {
    period: ClickstreamPeriod!
    basis: String!
    categories: [ClickstreamInterestCategory!]!
    entities: [ClickstreamInterestEntity!]!
  }

  type ClickstreamIgnoredItem {
    entity_type: String!
    entity_id: String!
    presented: Int!
    seen: Int!
    clicked: Int!
    last_seen_at: String!
  }

  type ClickstreamIgnoredContent {
    period: ClickstreamPeriod!
    items: [ClickstreamIgnoredItem!]!
  }

  type ClickstreamComponentRow {
    component_id: String!
    screen_name: String!
    component_type: String!
    presented: Int!
    impressions: Int!
    viewed: Int!
    clicks: Int!
    rage_clicks: Int!
    dead_clicks: Int!
    click_through_rate: Float!
    rage_rate: Float!
    avg_exposure_ms: Int
  }

  type ClickstreamComponentPerformance {
    period: ClickstreamPeriod!
    components: [ClickstreamComponentRow!]!
  }

  type ClickstreamScreenRow {
    screen_name: String!
    views: Int!
    exits: Int!
    exit_rate: Float!
    errors: Int!
    frustration_events: Int!
    avg_time_ms: Int
    load_p50_ms: Int
    load_p90_ms: Int
  }

  type ClickstreamScreenPerformance {
    period: ClickstreamPeriod!
    screens: [ClickstreamScreenRow!]!
  }

  type ClickstreamFeatureAdoptionRow {
    key: String!
    users: Int!
    adoption: Float!
    underutilized: Boolean!
  }

  type ClickstreamFeatureAdoption {
    period: ClickstreamPeriod!
    active_users: Int!
    features: [ClickstreamFeatureAdoptionRow!]!
  }

  type ClickstreamScreenDropoff {
    screen_name: String!
    sessions: Int!
    exits: Int!
    exit_rate: Float!
  }

  type ClickstreamBookingDropoff {
    started: Int!
    completed: Int!
    abandoned: Int!
    by_exit_screen: [ClickstreamCount!]!
  }

  type ClickstreamDropoff {
    period: ClickstreamPeriod!
    screens: [ClickstreamScreenDropoff!]!
    "Bookings started on the device with no pod joined on the server within two hours."
    booking: ClickstreamBookingDropoff!
  }

  type ClickstreamFrustration {
    period: ClickstreamPeriod!
    total: Int!
    rage_click_rate: Float!
    by_kind: [ClickstreamCount!]!
    by_screen: [ClickstreamCount!]!
    by_component: [ClickstreamCount!]!
  }

  type ClickstreamSegments {
    period: ClickstreamPeriod!
    basis: String!
    segments: [ClickstreamCount!]!
  }

  type ClickstreamCampaignRow {
    campaign: String!
    source: String!
    sessions: Int!
    members: Int!
    converted: Int!
    conversion_rate: Float!
  }

  type ClickstreamAttribution {
    period: ClickstreamPeriod!
    basis: String!
    campaigns: [ClickstreamCampaignRow!]!
  }

  type ClickstreamPlatformRow {
    platform: String!
    events: Int!
    users: Int!
    sessions: Int!
    avg_session_ms: Int!
    screens_per_session: Float!
    frustration_per_session: Float!
  }

  type ClickstreamPlatformComparison {
    period: ClickstreamPeriod!
    platforms: [ClickstreamPlatformRow!]!
  }

  type ClickstreamPeriodMetric {
    key: String!
    current: Int!
    previous: Int!
    change: Float
  }

  type ClickstreamPeriodComparison {
    period: ClickstreamPeriod!
    previous_from: String!
    previous_to: String!
    metrics: [ClickstreamPeriodMetric!]!
  }

  type ClickstreamEvidence {
    type: String!
    key: String!
    count: Int!
  }

  type ClickstreamInsight {
    id: String!
    kind: String!
    "OBSERVED (a measured fact) or INFERRED (a reading of one)."
    basis: String!
    severity: String!
    title: String!
    detail: String!
    metric: String!
    value: Float!
    baseline: Float
    sample: Int!
    confidence: Float!
    evidence: [ClickstreamEvidence!]!
  }

  type ClickstreamInsights {
    period: ClickstreamPeriod!
    note: String!
    frustration_events: Int!
    insights: [ClickstreamInsight!]!
  }

  type ClickstreamRootCauseFactor {
    dimension: String!
    value: String!
    failures: Int!
    failure_share: Float!
    baseline_share: Float!
    lift: Float
    confidence: Float!
  }

  type ClickstreamTrail {
    trail: String!
    count: Int!
  }

  type ClickstreamAiReading {
    summary: String!
    hypotheses: [String!]!
    next_steps: [String!]!
  }

  type ClickstreamRootCause {
    period: ClickstreamPeriod!
    failures: Int!
    sampled_failures: Int!
    factors: [ClickstreamRootCauseFactor!]!
    preceding_steps: [ClickstreamTrail!]!
    note: String!
    "Only while the AI Root Cause switch is on."
    ai: ClickstreamAiReading
  }

  type ClickstreamPredictionFactors {
    idle_days: Int!
    session_decline: Float!
    frustration_events: Int!
  }

  type ClickstreamPrediction {
    user_id: ID!
    churn_risk: Float!
    conversion_probability: Float!
    factors: ClickstreamPredictionFactors!
  }

  type ClickstreamPredictions {
    period: ClickstreamPeriod!
    basis: String!
    method: String!
    members_scored: Int!
    at_risk: [ClickstreamPrediction!]!
    likely_to_convert: [ClickstreamPrediction!]!
  }

  type ClickstreamUxScreen {
    screen_name: String!
    score: Int!
    views: Int!
    confidence: Float!
  }

  type ClickstreamUxQuality {
    period: ClickstreamPeriod!
    overall: Int
    screens: [ClickstreamUxScreen!]!
  }

  type ClickstreamSignalRow {
    key: String!
    count: Int!
    second: Int!
    rate: Float!
  }

  "One of the statistical signals: networks, notifications, CRM workflow (team level), experiments, rails or fraud indicators."
  type ClickstreamSignal {
    period: ClickstreamPeriod!
    kind: String!
    basis: String!
    note: String!
    rows: [ClickstreamSignalRow!]!
  }

  type ClickstreamHealthPlatform {
    platform: String!
    "OK, QUIET (no events for a day) or DISABLED."
    status: String!
    enabled: Boolean!
    last_event_at: String
    batches: Int!
    received: Int!
    stored: Int!
    bytes: Float!
    dropped: [ClickstreamCount!]!
  }

  type ClickstreamVersionRow {
    platform: String!
    app_version: String!
    config_version: Int
    schema_version: Int
    events: Int!
  }

  type ClickstreamTrackingHealth {
    days: Int!
    config_version: Int!
    killed: Boolean!
    throttle: String!
    platforms: [ClickstreamHealthPlatform!]!
    versions_last_24h: [ClickstreamVersionRow!]!
  }

  extend type Query {
    getClickstreamOverview(filter: ClickstreamFilterInput): ClickstreamOverview!
    "Events as stored, newest first, a page at a time (page_size up to 100)."
    queryClickstreamEvents(filter: ClickstreamFilterInput, page: Int, page_size: Int): ClickstreamEventPage!
    "The newest events of the last few minutes. Needs the Live Activity switch."
    getClickstreamLiveActivity(minutes: Int, limit: Int, filter: ClickstreamFilterInput): ClickstreamLiveActivity!
    "What one person did in the period. Recorded in the data-access audit log; reason required."
    getClickstreamUserActivity(user_id: ID!, filter: ClickstreamFilterInput, limit: Int, reason: String!): ClickstreamUserActivity!
    getClickstreamGlobalActivity(filter: ClickstreamFilterInput): ClickstreamGlobalActivity!
    "Screen paths: one person's sessions (with user_id, audited) or everybody's most common moves."
    getClickstreamUserJourney(user_id: ID, filter: ClickstreamFilterInput, reason: String): ClickstreamJourney!
    "Categories and entities a person (or everybody) engaged with — observed, not intent."
    getClickstreamUserInterests(user_id: ID, filter: ClickstreamFilterInput, reason: String): ClickstreamInterests!
    "Content presented or seen but never opened, per entity (pods, clubs, ads…)."
    getClickstreamIgnoredContent(user_id: ID, entity_type: String, filter: ClickstreamFilterInput, limit: Int, reason: String): ClickstreamIgnoredContent!
    "Sort by CLICKS, RAGE or IGNORED."
    getClickstreamComponentPerformance(filter: ClickstreamFilterInput, limit: Int, sort: String): ClickstreamComponentPerformance!
    getClickstreamScreenPerformance(filter: ClickstreamFilterInput, limit: Int): ClickstreamScreenPerformance!
    getClickstreamFeatureAdoption(filter: ClickstreamFilterInput): ClickstreamFeatureAdoption!
    getClickstreamConversionFunnel(steps: [ProductFunnelStepInput!]!, window_days: Int, filter: ClickstreamFilterInput): ProductFunnel!
    getClickstreamDropoffAnalysis(filter: ClickstreamFilterInput, limit: Int): ClickstreamDropoff!
    getClickstreamFrustrationAnalysis(filter: ClickstreamFilterInput): ClickstreamFrustration!
    "Retention cohorts (people coming back), not the retention policies of the data."
    getClickstreamRetentionCohorts(basis: ProductCohortBasis!, granularity: AnalyticsGranularity, filter: ClickstreamFilterInput): ProductRetention!
    "Engagement segments: power, regular, casual."
    getClickstreamCohorts(filter: ClickstreamFilterInput): ClickstreamSegments!
    getClickstreamCampaignAttribution(filter: ClickstreamFilterInput): ClickstreamAttribution!
    compareClickstreamPlatforms(filter: ClickstreamFilterInput): ClickstreamPlatformComparison!
    compareClickstreamPeriods(filter: ClickstreamFilterInput): ClickstreamPeriodComparison!
    "Rule-based findings with evidence. Needs the Behaviour Intelligence switch."
    getClickstreamBehaviourInsights(filter: ClickstreamFilterInput): ClickstreamInsights!
    "Statistics behind a failure (and an AI reading while AI Root Cause is on). Needs Behaviour Intelligence."
    getClickstreamRootCauseAnalysis(event_name: String, error_code: String, action_status: String, filter: ClickstreamFilterInput): ClickstreamRootCause!
    "Heuristic churn risk and conversion likelihood. Needs the Predictive Analytics switch."
    getClickstreamPredictions(filter: ClickstreamFilterInput, limit: Int): ClickstreamPredictions!
    getClickstreamUxQuality(filter: ClickstreamFilterInput): ClickstreamUxQuality!
    "kind: NETWORK, NOTIFICATIONS, CRM_WORKFLOW, AB_TESTS, RAILS or FRAUD."
    getClickstreamSignal(kind: String!, filter: ClickstreamFilterInput): ClickstreamSignal!
    getClickstreamTrackingHealth(days: Int): ClickstreamTrackingHealth!
  }
`;
