/** Clickstream & Behaviour › Data Management, Scheduler & Audit, Access. */
export const clickstreamDataTypeDefs = /* GraphQL */ `
  type ClickstreamTypeCount {
    key: String!
    count: Float!
    bytes: Float!
  }

  type ClickstreamRecoverable {
    data_type: String!
    rows: Float!
    bytes: Float!
  }

  type ClickstreamStorage {
    environment: String!
    total_bytes: Float!
    raw_event_bytes: Float!
    session_metadata_bytes: Float!
    session_replay_bytes: Float!
    screen_recording_bytes: Float!
    ui_snapshot_bytes: Float!
    heatmap_bytes: Float!
    error_log_bytes: Float!
    performance_bytes: Float!
    aggregated_bytes: Float!
    index_bytes: Float!
    events: Float!
    sessions: Float!
    files: Int!
    by_feature: [ClickstreamTypeCount!]!
    quota_bytes: Float!
    usage_share: Float!
    "What retention would free right now."
    recoverable: [ClickstreamRecoverable!]!
  }

  type ClickstreamGrowthDay {
    date: String!
    stored: Float!
    received: Float!
    dropped: Float!
    bytes: Float!
  }

  type ClickstreamStorageForecast {
    days: Int!
    series: [ClickstreamGrowthDay!]!
    by_platform: [ClickstreamCount!]!
    daily_growth_bytes: Float!
    weekly_growth_bytes: Float!
    monthly_forecast_bytes: Float!
    avg_bytes_per_session: Float!
    avg_events_per_user: Float!
    dropped_events: Float!
  }

  type ClickstreamResourceUsage {
    cpu_load_pct: Int!
    memory_used_pct: Int!
    process_rss_mb: Int!
    heap_used_mb: Int!
    ingestion_per_minute: Int!
    "Ingestion writes each batch as it arrives: there is no backlog."
    processing_queue: Int!
    throttle: String!
    throttle_reason: String!
    throttle_since: String
    last_check_at: String
  }

  type ClickstreamDataTypeInfo {
    key: String!
    retention: String!
    description: String!
    "Fields are removed from events instead of deleting them."
    field_level: Boolean!
    has_files: Boolean!
  }

  type ClickstreamDeletionCount {
    data_type: String!
    rows: Float!
    bytes: Float!
    files: Int!
    "DELETE, or UNSET for field-level types."
    action: String!
  }

  type ClickstreamDeletionPreview {
    preview_id: ID!
    environment: String!
    "The exact scope in words, with the time zone."
    scope: String!
    timezone: String!
    as_of: String!
    expires_at: String!
    counts: [ClickstreamDeletionCount!]!
    total_rows: Float!
    total_files: Int!
    recoverable_bytes: Float!
    skipped: [String!]!
    note: String!
  }

  type ClickstreamDeletionStarted {
    job_id: ID!
    already_started: Boolean!
  }

  type ClickstreamDeletionReportRow {
    data_type: String!
    rows: Float!
    files: Int!
    bytes: Float!
  }

  type ClickstreamDeletionStatus {
    job_id: ID!
    "RUNNING, COMPLETED, FAILED or CANCELLED."
    status: String!
    total: Float!
    processed: Float!
    failed: Int!
    failures: [String!]!
    current_type: String
    report: [ClickstreamDeletionReportRow!]!
    error: String!
    started_at: String!
    finished_at: String
  }

  type ClickstreamExport {
    format: String!
    rows: Int!
    truncated: Boolean!
    content: String!
  }

  type ClickstreamJobSchedule {
    kind: String!
    every_minutes: Int!
    minute: Int!
    time_of_day: String!
    weekday: Int!
    day_of_month: Int!
    cron: String!
  }

  type ClickstreamJob {
    key: String!
    label: String!
    description: String!
    "The switch that must be on for it to run."
    feature: String
    enabled: Boolean!
    paused: Boolean!
    schedule: ClickstreamJobSchedule!
    timezone: String!
    window_start: String!
    window_end: String!
    max_duration_minutes: Int!
    batch_size: Int!
    retry_count: Int!
    retry_interval_minutes: Int!
    concurrency: Int!
    max_cpu_pct: Int!
    running: Boolean!
    next_run_at: String
    last_run_at: String
    last_status: String
    last_error: String!
    upcoming: [String!]!
  }

  type ClickstreamJobRun {
    id: ID!
    job_key: String!
    "RUNNING, SUCCEEDED, FAILED, SKIPPED or CANCELLED."
    status: String!
    trigger: String!
    dry_run: Boolean!
    attempt: Int!
    started_at: String!
    completed_at: String
    duration_ms: Float!
    processed: Float!
    deleted: Float!
    failed: Float!
    bytes_recovered: Float!
    error: String!
    details_json: String!
  }

  type ClickstreamJobRunPage {
    page: Int!
    page_size: Int!
    total: Int!
    runs: [ClickstreamJobRun!]!
  }

  type ClickstreamAuditEntry {
    id: ID!
    "CONFIG, DATA_ACCESS, EXPORT, DELETION, SCHEDULER, SECURITY or ACCESS."
    category: String!
    action: String!
    outcome: String!
    actor_kind: String!
    actor_name: String!
    reason: String!
    message: String!
    scope_json: String!
    before_json: String
    after_json: String
    created_at: String!
  }

  type ClickstreamAuditPage {
    page: Int!
    page_size: Int!
    total: Int!
    logs: [ClickstreamAuditEntry!]!
  }

  type ClickstreamRoleAccess {
    role: String!
    permissions: [String!]!
    default_permissions: [String!]!
    customized: Boolean!
    locked: Boolean!
  }

  type ClickstreamPersonAccess {
    id: ID!
    subject_type: String!
    subject: String!
    subject_name: String!
    permissions: [String!]!
    note: String!
    expires_at: String
    updated_by_name: String!
    updated_at: String!
  }

  type ClickstreamAccessOverview {
    permissions: [String!]!
    human_only: [String!]!
    roles: [ClickstreamRoleAccess!]!
    people: [ClickstreamPersonAccess!]!
  }

  type ClickstreamMyAccess {
    user_id: ID!
    actor_kind: String!
    permissions: [String!]!
  }

  input ClickstreamDeletionInput {
    "Data types (listClickstreamDataTypes)."
    data_types: [String!]!
    "BEFORE, AFTER, BETWEEN, OLDER_THAN, ON_DATE, SELECTED_RECORDS, SELECTED_SESSIONS, USER or ALL_MATCHING."
    condition: String!
    "YYYY-MM-DD for BEFORE, AFTER and ON_DATE."
    date: String
    from: String
    to: String
    older_than_days: Int
    record_ids: [ID!]
    session_ids: [String!]
    user_id: ID
    "The zone the days are read in; defaults to Asia/Kolkata."
    timezone: String
    platform: String
    app_version: String
    screen_name: String
    component_id: String
    event_names: [String!]
    recording_trigger: String
  }

  input ClickstreamJobScheduleInput {
    "EVERY_MINUTES, HOURLY, DAILY, WEEKLY, MONTHLY or CRON."
    kind: String!
    every_minutes: Int
    minute: Int
    time_of_day: String
    weekday: Int
    day_of_month: Int
    cron: String
  }

  input ClickstreamJobInput {
    key: String!
    "EDIT (default), PAUSE, RESUME, ENABLE or DISABLE."
    action: String
    schedule: ClickstreamJobScheduleInput
    timezone: String
    window_start: String
    window_end: String
    max_duration_minutes: Int
    batch_size: Int
    retry_count: Int
    retry_interval_minutes: Int
    max_cpu_pct: Int
    reason: String!
  }

  input ClickstreamAccessInput {
    "ROLE or USER."
    subject_type: String!
    subject: String!
    permissions: [String!]!
    note: String
    "Required for a person, within 90 days."
    expires_at: String
  }

  extend type Query {
    getClickstreamStorage: ClickstreamStorage!
    getClickstreamStorageForecast(days: Int): ClickstreamStorageForecast!
    getClickstreamResourceUsage: ClickstreamResourceUsage!
    listClickstreamDataTypes: [ClickstreamDataTypeInfo!]!
    getClickstreamDeletionStatus(job_id: ID!): ClickstreamDeletionStatus!
    "Dry run: counts what a deletion would remove. Nothing is deleted."
    previewClickstreamDelete(input: ClickstreamDeletionInput!): ClickstreamDeletionPreview!
    "Events as CSV or JSON (up to 10,000). Needs Data Export; audited."
    exportClickstreamData(filter: ClickstreamFilterInput, format: String!, limit: Int, reason: String!): ClickstreamExport!
    "The retention policy of every data type (days)."
    getClickstreamRetention: [ClickstreamRetentionEntry!]!
    listClickstreamSchedulerJobs: [ClickstreamJob!]!
    getClickstreamJobHistory(job_key: String, status: String, page: Int, page_size: Int): ClickstreamJobRunPage!
    getClickstreamAuditLogs(category: String, actor_id: ID, action: String, from: String, to: String, page: Int, page_size: Int): ClickstreamAuditPage!
    getClickstreamAccess: ClickstreamAccessOverview!
    myClickstreamAccess: ClickstreamMyAccess!
  }

  extend type Mutation {
    manageClickstreamStorageLimits(input: ClickstreamQuotasInput!, reason: String!): ClickstreamConfig!
    "Deletes what a preview counted, in the background. Needs confirm: true and a reason."
    bulkClickstreamDelete(preview_id: ID!, confirm: Boolean!, reason: String!): ClickstreamDeletionStarted!
    cancelClickstreamDeletion(job_id: ID!): Boolean!
    updateClickstreamRetention(policies: [ClickstreamRetentionInput!]!, reason: String!): ClickstreamConfig!
    manageClickstreamScheduler(input: ClickstreamJobInput!): ClickstreamJob!
    "Runs a job now (dry_run counts without changing anything)."
    runClickstreamJob(job_key: String!, dry_run: Boolean): ClickstreamJobRun!
    cancelClickstreamJobRun(run_id: ID!): Boolean!
    saveClickstreamAccess(input: ClickstreamAccessInput!): ClickstreamPersonAccess!
    removeClickstreamAccess(id: ID!): Boolean!
  }
`;
