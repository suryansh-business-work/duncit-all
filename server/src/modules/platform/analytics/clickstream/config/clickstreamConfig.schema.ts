/**
 * Clickstream & Behaviour › Configuration. Field names start with their verb
 * (`getClickstreamConfig`) so the MCP tools read `clickstream_get_config`.
 */
export const clickstreamConfigTypeDefs = /* GraphQL */ `
  type ClickstreamSwitch {
    key: String!
    "PLATFORM, COLLECTION, SESSION, INTELLIGENCE or OPERATIONS."
    group: String!
    enabled: Boolean!
    default_enabled: Boolean!
    "Fails closed on a device whose configuration is stale."
    sensitive: Boolean!
    "Stops collection on the device (otherwise it governs server work)."
    collection: Boolean!
    "default, global, or the rule that decided it (PLATFORM:android, USER:…)."
    source: String!
  }

  type ClickstreamLimits {
    batch_size: Int!
    flush_interval_ms: Int!
    max_queue: Int!
    max_events_per_session: Int!
    max_events_per_user_day: Int!
    max_payload_bytes: Int!
    sample_rate: Float!
    replay_sample_rate: Float!
    config_refresh_seconds: Int!
    config_ttl_seconds: Int!
    slow_api_ms: Int!
  }

  type ClickstreamRecordingRules {
    fps: Int!
    resolution_scale: Float!
    max_duration_seconds: Int!
    max_bytes: Int!
    max_per_user_day: Int!
    max_per_day: Int!
    upload_max_bytes: Int!
    wifi_only: Boolean!
    min_battery_pct: Int!
    error_triggered: Boolean!
  }

  type ClickstreamQuotas {
    max_storage_mb: Int!
    max_daily_events: Int!
    max_replay_mb: Int!
    max_recording_mb: Int!
    max_queue: Int!
    max_cpu_pct: Int!
    max_memory_pct: Int!
    max_bandwidth_mb_day: Int!
    warning_pct: Int!
    critical_pct: Int!
  }

  type ClickstreamPrivacy {
    excluded_screens: [String!]!
    excluded_components: [String!]!
  }

  type ClickstreamRetentionEntry {
    data_type: String!
    days: Int!
    default_days: Int!
  }

  type ClickstreamFeatureValue {
    key: String!
    enabled: Boolean!
  }

  type ClickstreamRule {
    id: ID!
    "GLOBAL, PLATFORM, APP_VERSION, SEGMENT, USER, SCREEN, COMPONENT or EVENT."
    scope: String!
    match: String!
    "For a USER rule, the person's name."
    match_label: String!
    platform: String!
    features: [ClickstreamFeatureValue!]!
    sample_rate: Float
    enabled: Boolean!
    starts_at: String
    expires_at: String
    "Whether the rule applies right now (enabled and inside its window)."
    live: Boolean!
    reason: String!
    updated_at: String!
  }

  type ClickstreamConfig {
    environment: String!
    version: Int!
    killed: Boolean!
    kill_reason: String!
    kill_at: String
    "NONE, WARNING (verbose events and capture paused) or CRITICAL (only essential events)."
    throttle: String!
    throttle_reason: String!
    switches: [ClickstreamSwitch!]!
    limits: ClickstreamLimits!
    recording: ClickstreamRecordingRules!
    quotas: ClickstreamQuotas!
    privacy: ClickstreamPrivacy!
    retention: [ClickstreamRetentionEntry!]!
    rules: [ClickstreamRule!]!
    updated_at: String!
  }

  type ClickstreamScreenRule {
    screen: String!
    all_off: Boolean!
    events_off: [String!]!
    record: Boolean!
  }

  type ClickstreamComponentRule {
    component: String!
    all_off: Boolean!
    events_off: [String!]!
  }

  type ClickstreamClientRecording {
    fps: Int!
    resolution_scale: Float!
    max_duration_seconds: Int!
    max_bytes: Int!
    upload_max_bytes: Int!
    wifi_only: Boolean!
    min_battery_pct: Int!
    error_triggered: Boolean!
  }

  "What one app collects right now. Only answers — never the rules or who they name."
  type ClickstreamClientConfig {
    version: Int!
    enabled: Boolean!
    features: [String!]!
    sensitive_features: [String!]!
    disabled_events: [String!]!
    unsampled_events: [String!]!
    excluded_screens: [String!]!
    excluded_components: [String!]!
    screen_rules: [ClickstreamScreenRule!]!
    component_rules: [ClickstreamComponentRule!]!
    sample_rate: Float!
    replay_sample_rate: Float!
    batch_size: Int!
    flush_interval_ms: Int!
    max_queue: Int!
    max_events_per_session: Int!
    max_payload_bytes: Int!
    slow_api_ms: Int!
    refresh_seconds: Int!
    "After this, sensitive features read as off on the device until a refresh."
    expires_at: String!
    recording: ClickstreamClientRecording!
  }

  "The effective configuration for one platform, version and person — the preview."
  type ClickstreamEffectiveConfig {
    version: Int!
    enabled: Boolean!
    killed: Boolean!
    throttle: String!
    switches: [ClickstreamSwitch!]!
    sample_rate: Float!
    replay_sample_rate: Float!
    disabled_events: [String!]!
    screen_rules: [ClickstreamScreenRule!]!
    component_rules: [ClickstreamComponentRule!]!
    excluded_screens: [String!]!
  }

  type ClickstreamRegisteredEvent {
    name: String!
    "VISIBILITY, INTERACTION, SCROLL, NAVIGATION, FORM, SEARCH, LIFECYCLE, FRUSTRATION, PERFORMANCE or BUSINESS."
    category: String!
    feature: String!
    "ESSENTIAL, NORMAL or VERBOSE."
    priority: String!
    "BASIC, RAW, PERFORMANCE or ERROR — decides its retention."
    data_class: String!
    description: String!
  }

  type ClickstreamConfigVersion {
    version: Int!
    action: String!
    reason: String!
    summary: String!
    changed_by_name: String!
    created_at: String!
  }

  input ClickstreamFeatureValueInput {
    key: String!
    enabled: Boolean!
  }

  input ClickstreamLimitsInput {
    batch_size: Int
    flush_interval_ms: Int
    max_queue: Int
    max_events_per_session: Int
    max_events_per_user_day: Int
    max_payload_bytes: Int
    sample_rate: Float
    replay_sample_rate: Float
    config_refresh_seconds: Int
    config_ttl_seconds: Int
    slow_api_ms: Int
  }

  input ClickstreamRecordingInput {
    fps: Int
    resolution_scale: Float
    max_duration_seconds: Int
    max_bytes: Int
    max_per_user_day: Int
    max_per_day: Int
    upload_max_bytes: Int
    wifi_only: Boolean
    min_battery_pct: Int
    error_triggered: Boolean
  }

  input ClickstreamQuotasInput {
    max_storage_mb: Int
    max_daily_events: Int
    max_replay_mb: Int
    max_recording_mb: Int
    max_queue: Int
    max_cpu_pct: Int
    max_memory_pct: Int
    max_bandwidth_mb_day: Int
    warning_pct: Int
    critical_pct: Int
  }

  input ClickstreamRetentionInput {
    data_type: String!
    days: Int!
  }

  input ClickstreamSettingsInput {
    switches: [ClickstreamFeatureValueInput!]
    limits: ClickstreamLimitsInput
    recording: ClickstreamRecordingInput
    quotas: ClickstreamQuotasInput
    retention: [ClickstreamRetentionInput!]
    "The version you were looking at; a newer one saved in between refuses the change."
    expected_version: Int
    "Why — kept in the history and the audit log."
    reason: String!
  }

  input ClickstreamToggleInput {
    key: String!
    enabled: Boolean!
    "Temporary activation: the switch goes back on its own at this time (ISO 8601)."
    expires_at: String
    reason: String!
  }

  input ClickstreamRuleInput {
    "Leave out to add a rule; give it to change one."
    id: ID
    scope: String!
    "A platform, a version pattern (1.87.*, >=1.87.0), a segment (signed_in, anonymous, staff, role:ROLE), a user id, a screen (ends with * for a prefix), a component id, an event name, or * for GLOBAL."
    match: String!
    platform: String
    switches: [ClickstreamFeatureValueInput!]!
    sample_rate: Float
    enabled: Boolean
    "Scheduled activation (ISO 8601)."
    starts_at: String
    "Temporary activation: the rule ends on its own (ISO 8601). Required within 30 days when it turns capture on for one person."
    expires_at: String
    reason: String!
  }

  input ClickstreamSamplingInput {
    "Share of sessions that send non-essential events, 0 to 1. Leave out to keep."
    sample_rate: Float
    "Share of sessions recorded for replay while replay is on, 0 to 1."
    replay_sample_rate: Float
    "Sample one scope only (PLATFORM, APP_VERSION, SEGMENT, GLOBAL) instead of the default."
    scope: String
    match: String
    expires_at: String
    reason: String!
  }

  input ClickstreamExclusionsInput {
    add_screens: [String!]
    remove_screens: [String!]
    add_components: [String!]
    remove_components: [String!]
    reason: String!
  }

  input ClickstreamImportInput {
    config_json: String!
    reason: String!
  }

  extend type Query {
    "What this app collects right now (public: a visitor's app asks too). Never sent to an AI tool."
    clickstreamClientConfig(platform: String!, app_version: String): ClickstreamClientConfig!
    getClickstreamConfig: ClickstreamConfig!
    "The configuration one platform, version and person would get — the preview. Give user_id or segment to see a narrower view."
    getClickstreamEffectiveConfig(platform: String!, app_version: String, user_id: ID, segment: String): ClickstreamEffectiveConfig!
    listClickstreamFeatures: [ClickstreamSwitch!]!
    "The standard event registry, optionally one category."
    getClickstreamEventRegistry(category: String): [ClickstreamRegisteredEvent!]!
    listClickstreamConfigVersions(limit: Int): [ClickstreamConfigVersion!]!
    "The configuration as a JSON file (rules naming one person are left out)."
    exportClickstreamConfig: String!
  }

  extend type Mutation {
    updateClickstreamConfig(input: ClickstreamSettingsInput!): ClickstreamConfig!
    toggleClickstreamFeature(input: ClickstreamToggleInput!): ClickstreamConfig!
    manageClickstreamSampling(input: ClickstreamSamplingInput!): ClickstreamConfig!
    manageClickstreamExclusions(input: ClickstreamExclusionsInput!): ClickstreamConfig!
    saveClickstreamRule(input: ClickstreamRuleInput!): ClickstreamRule!
    deleteClickstreamRule(id: ID!, reason: String!): Boolean!
    "Stops all collection and capture on every app at once."
    emergencyDisableClickstream(reason: String!): ClickstreamConfig!
    clearClickstreamEmergency(reason: String!): ClickstreamConfig!
    resetClickstreamConfig(reason: String!): ClickstreamConfig!
    importClickstreamConfig(input: ClickstreamImportInput!): ClickstreamConfig!
    rollbackClickstreamConfig(version: Int!, reason: String!): ClickstreamConfig!
  }
`;
