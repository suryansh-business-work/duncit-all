import type { ClickstreamClientConfig } from '../../../src/analytics/clickstream/config';

/** A client config as the server sends it, everything on, overridable per test. */
export function clientConfig(overrides: Partial<ClickstreamClientConfig> = {}): ClickstreamClientConfig {
  return {
    version: 7,
    enabled: true,
    features: ['essential', 'click_touch', 'scroll', 'session_replay', 'screen_recording', 'network_metadata'],
    sensitive_features: ['session_replay', 'ui_snapshots', 'ui_state_delta', 'screen_recording'],
    disabled_events: ['element_hover'],
    unsampled_events: ['screen_view', 'app_open', 'session_started'],
    excluded_screens: ['Login', 'Wa*'],
    excluded_components: ['card-number'],
    screen_rules: [
      { screen: 'Home', all_off: false, events_off: ['scroll_ended'], record: true },
      { screen: 'Quiet', all_off: true, events_off: [], record: false },
    ],
    component_rules: [
      { component: 'promo', all_off: false, events_off: ['element_impression'] },
      { component: 'muted', all_off: true, events_off: [] },
    ],
    sample_rate: 1,
    replay_sample_rate: 1,
    batch_size: 5,
    flush_interval_ms: 3_000,
    max_queue: 50,
    max_events_per_session: 2_000,
    max_payload_bytes: 64_000,
    slow_api_ms: 3_000,
    refresh_seconds: 300,
    expires_at: '2026-10-31T11:00:00.000Z',
    recording: { fps: 1, resolution_scale: 0.5, max_duration_seconds: 120, max_bytes: 5_000_000, upload_max_bytes: 1_000_000, wifi_only: true, min_battery_pct: 30, error_triggered: false },
    ...overrides,
  };
}
