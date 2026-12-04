import type { SettingSpec } from '../common/settings-form';

/** A setting before its words are translated: the label is a translation key. */
export type KeyedSpec = SettingSpec;

/** What the apps batch, queue and send — the server's own bounds (clickstreamConfig.validators.ts). */
export const LIMIT_SPECS: readonly KeyedSpec[] = [
  { name: 'batch_size', label: 'analytics.clickstream.limits.batchSize', kind: 'int', min: 1, max: 50 },
  { name: 'flush_interval_ms', label: 'analytics.clickstream.limits.flushInterval', kind: 'int', min: 1000, max: 300_000 },
  { name: 'max_queue', label: 'analytics.clickstream.limits.maxQueue', kind: 'int', min: 20, max: 2000 },
  { name: 'max_events_per_session', label: 'analytics.clickstream.limits.perSession', kind: 'int', min: 50, max: 50_000 },
  { name: 'max_events_per_user_day', label: 'analytics.clickstream.limits.perUserDay', kind: 'int', min: 100, max: 200_000 },
  { name: 'max_payload_bytes', label: 'analytics.clickstream.limits.payload', kind: 'int', min: 4000, max: 512_000 },
  { name: 'config_refresh_seconds', label: 'analytics.clickstream.limits.refresh', kind: 'int', min: 30, max: 86_400 },
  { name: 'config_ttl_seconds', label: 'analytics.clickstream.limits.ttl', kind: 'int', min: 60, max: 604_800 },
  { name: 'slow_api_ms', label: 'analytics.clickstream.limits.slowApi', kind: 'int', min: 200, max: 60_000 },
];

/** How screen recordings are made — pixels, so they are bounded tightly. */
export const RECORDING_SPECS: readonly KeyedSpec[] = [
  { name: 'fps', label: 'analytics.clickstream.recording.fps', kind: 'int', min: 1, max: 5 },
  { name: 'resolution_scale', label: 'analytics.clickstream.recording.scale', kind: 'float', min: 0.25, max: 1, step: 0.05 },
  { name: 'max_duration_seconds', label: 'analytics.clickstream.recording.maxDuration', kind: 'int', min: 5, max: 600 },
  { name: 'max_bytes', label: 'analytics.clickstream.recording.maxBytes', kind: 'int', min: 100_000, max: 50_000_000 },
  { name: 'max_per_user_day', label: 'analytics.clickstream.recording.perUserDay', kind: 'int', min: 1, max: 20 },
  { name: 'max_per_day', label: 'analytics.clickstream.recording.perDay', kind: 'int', min: 1, max: 10_000 },
  { name: 'upload_max_bytes', label: 'analytics.clickstream.recording.uploadMax', kind: 'int', min: 50_000, max: 5_000_000 },
  { name: 'min_battery_pct', label: 'analytics.clickstream.recording.minBattery', kind: 'int', min: 0, max: 100 },
  { name: 'wifi_only', label: 'analytics.clickstream.recording.wifiOnly', kind: 'boolean' },
  { name: 'error_triggered', label: 'analytics.clickstream.recording.errorTriggered', kind: 'boolean' },
];
