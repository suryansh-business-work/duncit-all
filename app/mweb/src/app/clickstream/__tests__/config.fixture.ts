import type { ClickstreamClientConfig } from '@duncit/user-core';

/** A client config with the given switches on, everything else as the server sends it. */
export function configWith(features: string[], overrides: Partial<ClickstreamClientConfig> = {}): ClickstreamClientConfig {
  return {
    version: 3,
    enabled: true,
    features,
    sensitive_features: ['session_replay', 'ui_snapshots', 'ui_state_delta', 'screen_recording'],
    disabled_events: [],
    unsampled_events: ['screen_view', 'app_open', 'session_started'],
    excluded_screens: ['/login*'],
    excluded_components: [],
    screen_rules: [],
    component_rules: [],
    sample_rate: 1,
    replay_sample_rate: 1,
    batch_size: 50,
    flush_interval_ms: 60_000,
    max_queue: 500,
    max_events_per_session: 2_000,
    max_payload_bytes: 64_000,
    slow_api_ms: 0,
    refresh_seconds: 300,
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    recording: { fps: 1, resolution_scale: 0.5, max_duration_seconds: 120, max_bytes: 5_000_000, upload_max_bytes: 1_000_000, wifi_only: true, min_battery_pct: 30, error_triggered: false },
    ...overrides,
  };
}
