import { gql } from '@/generated/graphql';

/**
 * The product-analytics batch — the native twin of mWeb's
 * `app/productAnalytics.ts` (rule 27). Signed in or not; the server stores
 * nothing without the analytics consent the request header carries.
 */
export const RecordAppEventsDocument = gql(`
  mutation MobileRecordAppEvents($events: [AppEventInput!]!) {
    recordAppEvents(events: $events)
  }
`);

/**
 * The clickstream runtime switches this app collects under (twin of mWeb's
 * `ClickstreamClientConfig` in app/clickstream/gate.ts). Public: a signed-out
 * device asks too; signed in, the person's own rules apply.
 */
export const ClickstreamClientConfigDocument = gql(`
  query MobileClickstreamClientConfig($platform: String!, $app_version: String) {
    clickstreamClientConfig(platform: $platform, app_version: $app_version) {
      version
      enabled
      features
      sensitive_features
      disabled_events
      unsampled_events
      excluded_screens
      excluded_components
      screen_rules {
        screen
        all_off
        events_off
        record
      }
      component_rules {
        component
        all_off
        events_off
      }
      sample_rate
      replay_sample_rate
      batch_size
      flush_interval_ms
      max_queue
      max_events_per_session
      max_payload_bytes
      slow_api_ms
      refresh_seconds
      expires_at
      recording {
        fps
        resolution_scale
        max_duration_seconds
        max_bytes
        upload_max_bytes
        wifi_only
        min_battery_pct
        error_triggered
      }
    }
  }
`);
