import type { ClickstreamLimits, ClickstreamPrivacy, ClickstreamQuotas, ClickstreamRecordingRules } from './clickstreamConfig.model';

/**
 * What a fresh environment starts with. Every value is editable in Analytics ›
 * Clickstream & Behaviour › Configuration; "Reset to defaults" comes back here.
 */

export const DEFAULT_LIMITS: ClickstreamLimits = {
  batch_size: 20,
  flush_interval_ms: 10_000,
  max_queue: 200,
  max_events_per_session: 2_000,
  max_events_per_user_day: 10_000,
  max_payload_bytes: 64_000,
  sample_rate: 1,
  replay_sample_rate: 0.1,
  config_refresh_seconds: 300,
  config_ttl_seconds: 3_600,
  slow_api_ms: 3_000,
};

/** Screen recording is off by default (its switch); these are the limits once somebody turns it on. */
export const DEFAULT_RECORDING: ClickstreamRecordingRules = {
  fps: 1,
  resolution_scale: 0.5,
  max_duration_seconds: 120,
  max_bytes: 5_000_000,
  max_per_user_day: 2,
  max_per_day: 200,
  upload_max_bytes: 1_000_000,
  wifi_only: true,
  min_battery_pct: 30,
  error_triggered: false,
};

export const DEFAULT_QUOTAS: ClickstreamQuotas = {
  max_storage_mb: 20_480,
  max_daily_events: 2_000_000,
  max_replay_mb: 5_120,
  max_recording_mb: 5_120,
  max_queue: 50_000,
  max_cpu_pct: 70,
  max_memory_pct: 80,
  max_bandwidth_mb_day: 2_048,
  warning_pct: 75,
  critical_pct: 90,
};

/**
 * Screens nothing is ever collected on (spec §18): sign-in and OTP, payment and
 * checkout, every chat, credentials and personal details. A name ending in `*`
 * covers every screen that starts with it. The member app and the CRM app name
 * screens by route; mWeb by path with ids replaced by `:id`.
 */
export const DEFAULT_PRIVACY: ClickstreamPrivacy = {
  excluded_screens: [
    // Member app and CRM app routes
    'Login', 'Signup', 'ForgotPassword', 'Verification', 'Checkout', 'ProductCheckout', 'GiftCardCheckout',
    'GiftCardRedeem', 'GiftCardClaim', 'Wallet', 'DuncitCoin', 'VenueEarnings', 'AddressBook', 'Privacy', 'Sos',
    'ChatRoom', 'Chats', 'ChatWithUs', 'LiveChat', 'VenueChat', 'VenueChats', 'AskDuncit',
    'TwoFactor', 'SecurityVerification', 'Dialer', 'Call', 'PostCall', 'Callback', 'Wa*', 'Agent',
    // mWeb paths
    '/login*', '/register', '/forgot-password', '/verification', '/checkout*', '/product-checkout', '/gift-cards/checkout',
    '/gift-cards/redeem', '/gift-card/:id', '/host/wallet', '/duncit-coin', '/address-book', '/account/privacy',
    '/support/sos', '/support/chat', '/chats*', '/live-chat', '/venue-chat*', '/venues/chats', '/ask-duncit*',
  ],
  excluded_components: [],
};

/** Retention per data type, in days (spec §15; BASIC kept 395 days by user decision 2026-12-02). */
export const DEFAULT_RETENTION: Readonly<Record<string, number>> = {
  basic_events: 395,
  raw_clickstream: 30,
  session_metadata: 395,
  session_replay: 7,
  screen_recordings: 3,
  ui_snapshots: 7,
  network_metadata: 7,
  performance_logs: 30,
  error_sessions: 30,
  heatmap_raw: 30,
  heatmap_aggregates: 365,
  daily_summary: 730,
  conversion_aggregates: 730,
  temporary_exports: 1,
};

export const RETENTION_TYPES: readonly string[] = Object.keys(DEFAULT_RETENTION);

/** No data type is kept for ever: these are the bounds a person may set. */
export const RETENTION_BOUNDS = { min: 1, max: 1_095 } as const;
