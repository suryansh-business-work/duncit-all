import { CLICKSTREAM_FEATURES, defaultFeatures } from '../../clickstream.features';
import { DEFAULT_LIMITS, DEFAULT_RECORDING } from '../../config/clickstreamConfig.defaults';
import { clientSliceOf, isClickstreamPlatform, segmentsOf } from '../../config/clickstreamConfig.effective';
import { resolveClickstreamConfig } from '../../config/clickstreamConfig.resolve';

/** What an app is told: only the collection side, as plain answers, never the rules or who they name. */

const NOW = new Date('2026-12-02T10:00:00Z');

const effective = (globalFeatures: Record<string, boolean> = {}) =>
  resolveClickstreamConfig({
    version: 12,
    environment: 'staging',
    defaults: defaultFeatures('staging'),
    globalFeatures,
    killed: false,
    limits: { ...DEFAULT_LIMITS, config_ttl_seconds: 600 },
    recording: DEFAULT_RECORDING,
    excludedScreens: ['Login'],
    excludedComponents: [],
    rules: [],
    context: { platform: 'android', app_version: '1.0.0', user_id: null, segments: ['anonymous'] },
    now: NOW,
  });

describe('segmentsOf', () => {
  it('puts a visitor in the anonymous segment only', () => {
    expect(segmentsOf(null)).toEqual(['anonymous']);
  });

  it('marks a member signed in, with each role', () => {
    expect(segmentsOf({ roles: ['USER', 'HOST'] })).toEqual(['signed_in', 'role:USER', 'role:HOST']);
    expect(segmentsOf({ roles: [] })).toEqual(['signed_in']);
  });

  it('adds staff for any role that is not a member or partner role', () => {
    expect(segmentsOf({ roles: ['USER', 'TECH_MANAGER'] })).toEqual(['signed_in', 'staff', 'role:USER', 'role:TECH_MANAGER']);
  });
});

describe('isClickstreamPlatform', () => {
  it.each(['android', 'ios', 'web', 'mweb', 'crm_android', 'crm_ios'])('knows %s', (platform) => {
    expect(isClickstreamPlatform(platform)).toBe(true);
  });

  it.each(['', 'windows', 'Android'])('does not know %j', (platform) => {
    expect(isClickstreamPlatform(platform)).toBe(false);
  });
});

describe('clientSliceOf', () => {
  it('lists only the collection and session switches that are on, sorted', () => {
    const slice = clientSliceOf(effective({ mcp_access: true, data_export: true, session_replay: true }), NOW);
    expect(slice.features).toContain('session_replay');
    expect(slice.features).toContain('click_touch');
    expect(slice.features).not.toContain('mcp_access');
    expect(slice.features).not.toContain('data_export');
    expect(slice.features).not.toContain('heatmap_processing');
    expect(slice.features).not.toContain('gesture');
    expect([...slice.features].sort()).toEqual(slice.features);
  });

  it('tells which switches fail closed when the config goes stale', () => {
    expect(clientSliceOf(effective(), NOW).sensitive_features).toEqual(
      CLICKSTREAM_FEATURES.filter((entry) => entry.sensitive).map((entry) => entry.key)
    );
    expect(clientSliceOf(effective(), NOW).sensitive_features).toEqual(['session_replay', 'ui_snapshots', 'ui_state_delta', 'screen_recording']);
  });

  it('expires the copy after the configured time to live', () => {
    expect(clientSliceOf(effective(), NOW).expires_at).toBe('2026-12-02T10:10:00.000Z');
  });

  it('hands over the limits the app applies, and no rule, person or server-only limit', () => {
    const slice = clientSliceOf(effective(), NOW);
    expect(slice).toMatchObject({
      version: 12,
      enabled: true,
      batch_size: DEFAULT_LIMITS.batch_size,
      flush_interval_ms: DEFAULT_LIMITS.flush_interval_ms,
      refresh_seconds: DEFAULT_LIMITS.config_refresh_seconds,
      excluded_screens: ['Login'],
    });
    expect(slice).not.toHaveProperty('rules');
    expect(slice).not.toHaveProperty('sources');
    expect(slice.recording).not.toHaveProperty('max_per_user_day');
    expect(slice.recording).not.toHaveProperty('max_per_day');
    expect(slice).not.toHaveProperty('max_events_per_user_day');
  });

  it('reads disabled and empty when collection is off', () => {
    const slice = clientSliceOf(effective({ master: false }), NOW);
    expect(slice.enabled).toBe(false);
    expect(slice.features).toEqual([]);
  });
});
