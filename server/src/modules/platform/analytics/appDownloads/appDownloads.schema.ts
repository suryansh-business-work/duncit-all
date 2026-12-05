export const appDownloadsTypeDefs = /* GraphQL */ `
  "The member app's platforms App Downloads reports on."
  enum DownloadPlatform {
    "Google Play / the Android app."
    ANDROID
    "App Store / the iOS app."
    IOS
  }

  """
  How far a store figure can be trusted. REPORTED: every day asked for is published, and a day without downloads is a real 0.
  PARTIAL: only some days are published (see days_reported); the rest are not yet, or before the history starts.
  NOT_YET_REPORTED: no day asked for is published yet; the stores publish one to three days late, so today is always this.
  NO_HISTORY: the days are before the first day the history holds.
  NOT_CONFIGURED: the store's credentials are not set in Tech > Environment Variables.
  INTEGRATION_ERROR: not published here because the last sync failed (see getAppStoreIntegrationStatus).
  """
  enum DownloadDataState {
    REPORTED
    PARTIAL
    NOT_YET_REPORTED
    NO_HISTORY
    NOT_CONFIGURED
    INTEGRATION_ERROR
  }

  "OK, STALE (newest published day older than the store normally lags), FAILING (last sync failed), WAITING (nothing published yet), NOT_CONFIGURED."
  enum DownloadHealth {
    OK
    STALE
    FAILING
    WAITING
    NOT_CONFIGURED
  }

  enum DownloadGranularity {
    DAY
    WEEK
    MONTH
  }

  """
  One store's OFFICIAL download numbers over store days. Google Play: downloads = Daily Device Installs (reinstalls included),
  first_time = Daily User Installs, redownloads = null (Google does not report it). App Store: first_time = First-time downloads,
  redownloads = Redownloads, downloads = both. Numbers are null unless state is REPORTED or PARTIAL. Store days are the store's
  own calendar days (report_zone), not the admin's.
  """
  type StoreDownloadFigure {
    platform: DownloadPlatform!
    store: AppInsightStore!
    downloads: Float
    first_time: Float
    redownloads: Float
    state: DownloadDataState!
    days_requested: Int!
    days_reported: Int!
    "The store days the numbers cover (yyyy-MM-dd); null when none are published."
    from: String
    to: String
    "America/Los_Angeles for Google Play, UTC for the App Store."
    report_zone: String!
  }

  """
  What Duncit observes itself, on the admin's days. NEVER store downloads and never to be added to them.
  first_opens: installs (device ids) seen opening the iOS/Android app for the first time; needs analytics consent; a download never opened does not count.
  registrations: accounts created (with a platform filter: accounts that have used that app). registrations_android / _ios: accounts that have used
  that app (an account can use both); registrations_app: accounts that have used either app, counted once. phone_verified: registrations whose phone
  is verified now. active_users / active_installations: signed-in members / device ids with an iOS or Android session (null for lifetime).
  """
  type ObservedDownloadFigures {
    first_opens: Int!
    first_opens_android: Int!
    first_opens_ios: Int!
    registrations: Int!
    registrations_android: Int!
    registrations_ios: Int!
    registrations_app: Int!
    phone_verified: Int!
    active_users: Int
    active_users_android: Int
    active_users_ios: Int
    active_installations: Int
    active_installations_android: Int
    active_installations_ios: Int
  }

  "A period: the stores' official figures for its dates and Duncit's own figures for its admin-zone days."
  type DownloadPeriod {
    "TODAY, YESTERDAY, LAST_7_DAYS, LAST_30_DAYS, LAST_90_DAYS or LIFETIME."
    key: String!
    from: String!
    to: String!
    stores: [StoreDownloadFigure!]!
    "Both stores' downloads added up, only when both are REPORTED for every day; null otherwise (never a half total)."
    store_total: Float
    observed: ObservedDownloadFigures!
  }

  type DownloadSummary {
    "The admin's time zone the periods are cut in (Asia/Kolkata for Duncit)."
    zone: String!
    generated_at: String!
    periods: [DownloadPeriod!]!
    "Everything the history holds; each store figure's from/to says which days that is."
    lifetime: DownloadPeriod!
    "Google's own lifetime Total User Installs on its newest day; null when Google Play is not synced."
    play_total_user_installs: Float
  }

  type TodayDownloads {
    zone: String!
    today: DownloadPeriod!
    "Each store's figure for its newest published day — what to quote while today is NOT_YET_REPORTED."
    latest_reported: [StoreDownloadFigure!]!
  }

  type DownloadDay {
    day: String!
    stores: [StoreDownloadFigure!]!
    observed: ObservedDownloadFigures!
  }

  type DownloadDayPage {
    from: String!
    to: String!
    zone: String!
    "Days in the range."
    total: Int!
    page: Int!
    page_size: Int!
    "Newest day first."
    rows: [DownloadDay!]!
  }

  "One line. metric: store_downloads, store_first_time (null where no day of the bucket is published), first_opens or registrations."
  type DownloadSeries {
    metric: String!
    "Null for registrations, which have no single platform."
    platform: DownloadPlatform
    values: [Float]!
    "The period just before, bucket by bucket, when compare was asked."
    previous: [Float]
  }

  type DownloadTrends {
    from: String!
    to: String!
    granularity: DownloadGranularity!
    zone: String!
    "Bucket start days (a week's Monday, a month's first day)."
    buckets: [String!]!
    series: [DownloadSeries!]!
  }

  type PlatformDownloadShare {
    platform: DownloadPlatform!
    store: StoreDownloadFigure!
    first_opens: Int!
    registrations: Int!
  }

  "source STORE: official downloads on published days; OBSERVED: Duncit's first opens."
  type DownloadSlice {
    platform: DownloadPlatform!
    source: String!
    key: String!
    value: Float!
  }

  type PlatformDownloadBreakdown {
    from: String!
    to: String!
    zone: String!
    platforms: [PlatformDownloadShare!]!
    "Store downloads per country (ISO code)."
    countries: [DownloadSlice!]!
    "Store downloads per device type, then first opens per device type."
    devices: [DownloadSlice!]!
  }

  """
  Conversion ESTIMATES. download_to_registration_pct = app_registrations / store_first_time, only when every store asked for is REPORTED
  (else null). first_open_to_sign_in_pct = signed_in_installs / first_opens. registration_to_phone_verified_pct = phone_verified / registrations.
  """
  type DownloadConversion {
    from: String!
    to: String!
    zone: String!
    stores: [StoreDownloadFigure!]!
    store_first_time: Float
    "Registrations by accounts that have used the app(s) asked for, each counted once."
    app_registrations: Int!
    registrations: Int!
    first_opens: Int!
    "Installs first seen in the range that a member has signed in on."
    signed_in_installs: Int!
    phone_verified: Int!
    download_to_registration_pct: Float
    first_open_to_sign_in_pct: Float
    registration_to_phone_verified_pct: Float
  }

  type DownloadStoreIntegration {
    platform: DownloadPlatform!
    store: AppInsightStore!
    configured: Boolean!
    "Blank Environment Variables fields."
    missing: [String!]!
    status: AppInsightStatus!
    health: DownloadHealth!
    "Last successful sync (ISO)."
    last_success_at: String
    last_attempt_at: String
    last_error: String
    first_day: String
    "Newest store day published, zeros included — the latest available reporting date."
    reported_through: String
    report_zone: String!
    "Days from reported_through to today in the store's zone."
    data_age_days: Int
    next_sync_at: String
    setup_url: String
  }

  type ObservedTrackingStatus {
    installs_tracked: Int!
    last_first_open_at: String
    last_app_session_at: String
  }

  type DownloadIntegrationStatus {
    checked_at: String!
    stores: [DownloadStoreIntegration!]!
    observed: ObservedTrackingStatus!
  }

  type DownloadSyncLogPage {
    total: Int!
    page: Int!
    page_size: Int!
    rows: [AppInsightSyncLog!]!
  }

  type DownloadBackfillResult {
    "Stores whose full re-read started (in the background)."
    stores_started: [AppInsightStore!]!
    "Why a store did not start, if any did not."
    skipped: [String!]!
    "Installs written while rebuilding first opens from stored app sessions; null when not asked."
    observed_installs_seeded: Int
    status: DownloadIntegrationStatus!
  }

  extend type Query {
    "Day by day, newest first, paged (page from 1, page_size 1-100, default 31): each store's official figure with its state, and Duncit's own figures. Range in the admin's days, at most a year, default the last 30 days."
    getAppDownloads(from: String, to: String, platform: DownloadPlatform, page: Int, page_size: Int): DownloadDayPage!
    "How many people downloaded Duncit today. Store figures for today are normally NOT_YET_REPORTED; latest_reported gives each store's newest published day. observed.first_opens and registrations are Duncit's own, not downloads."
    getTodayDownloads(platform: DownloadPlatform): TodayDownloads!
    "Today, yesterday, the last 7, 30 and 90 days and lifetime: store downloads per platform with state, plus first opens, registrations, phone-verified and active users."
    getDownloadSummary(platform: DownloadPlatform): DownloadSummary!
    "Daily, weekly or monthly lines of store downloads, first-time downloads, first opens and registrations, optionally against the period before."
    getDownloadTrends(from: String, to: String, granularity: DownloadGranularity, platform: DownloadPlatform, compare: Boolean): DownloadTrends!
    "Android vs iOS shares, store downloads by country and device, and first opens by device, over a range."
    getPlatformDownloadBreakdown(from: String, to: String, platform: DownloadPlatform): PlatformDownloadBreakdown!
    "Download-to-registration, first-open-to-sign-in and registration-to-phone-verified estimates over a range, with every part."
    getDownloadConversion(from: String, to: String, platform: DownloadPlatform): DownloadConversion!
    "Google Play and App Store integration health: configured, last successful sync, latest available reporting date, data age, next sync, errors; and first-open tracking."
    getAppStoreIntegrationStatus: DownloadIntegrationStatus!
    "Sync history, newest first, paged; filter by store and outcome."
    getDownloadSyncLogs(store: AppInsightStore, outcome: AppInsightSyncOutcome, page: Int, page_size: Int): DownloadSyncLogPage!
  }

  extend type Mutation {
    "Sync now: starts a background sync of one store or both (refused within 5 minutes of the last try or while one runs) and returns the integration status."
    syncAppDownloads(store: AppInsightStore): DownloadIntegrationStatus!
    "Backfill: forgets which store reports were read and re-reads every report the store keeps (Google: 25 months; Apple: the history snapshot and all daily reports), rewriting those days without doubling any; with include_observed (default true) also rebuilds first opens from stored app sessions."
    backfillDownloadHistory(store: AppInsightStore, include_observed: Boolean): DownloadBackfillResult!
  }
`;
