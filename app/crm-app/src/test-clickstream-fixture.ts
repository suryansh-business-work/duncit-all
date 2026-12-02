import {
  createClickstreamGate,
  type ClickstreamClientConfig,
  type ClickstreamGate,
} from '@duncit/user-core';

/**
 * A clickstream runtime config for specs: everything collected (rate 1), no
 * feature on unless named, valid far into the future. Not shipped code — the
 * coverage gate skips it like the other fixtures.
 */
export function clickstreamConfig(
  over: Partial<ClickstreamClientConfig> = {},
): ClickstreamClientConfig {
  return {
    version: 3,
    enabled: true,
    features: [],
    sensitive_features: ['ui_state_delta', 'screen_recording'],
    disabled_events: [],
    unsampled_events: [],
    excluded_screens: [],
    excluded_components: [],
    screen_rules: [],
    component_rules: [],
    sample_rate: 1,
    replay_sample_rate: 1,
    batch_size: 20,
    flush_interval_ms: 10_000,
    max_queue: 500,
    max_events_per_session: 5_000,
    max_payload_bytes: 500_000,
    slow_api_ms: 1_500,
    refresh_seconds: 300,
    expires_at: '2999-01-01T00:00:00.000Z',
    recording: {
      fps: 2,
      resolution_scale: 0.5,
      max_duration_seconds: 60,
      max_bytes: 10_000_000,
      upload_max_bytes: 2_000_000,
      wifi_only: false,
      min_battery_pct: 0,
      error_triggered: false,
    },
    ...over,
  };
}

/** A gate holding that config with these features on. */
export function gateWith(
  features: string[],
  over: Partial<ClickstreamClientConfig> = {},
): ClickstreamGate {
  const gate = createClickstreamGate();
  gate.set(clickstreamConfig({ features, ...over }));
  return gate;
}
