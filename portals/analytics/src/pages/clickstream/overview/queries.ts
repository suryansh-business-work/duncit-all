import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamOverview,
  ClickstreamTrackingHealth,
  QueryGetClickstreamOverviewArgs,
  QueryGetClickstreamTrackingHealthArgs,
} from '@duncit/gql-types';

export const CLICKSTREAM_OVERVIEW: TypedDocumentNode<{ getClickstreamOverview: ClickstreamOverview }, QueryGetClickstreamOverviewArgs> = gql`
  query ClickstreamOverview($filter: ClickstreamFilterInput) {
    getClickstreamOverview(filter: $filter) {
      period { from to granularity }
      total_events
      active_users
      total_sessions
      avg_session_duration_ms
      platform_distribution { key count }
      top_screens { key count }
      top_components { key count }
      converted_members
      conversion_rate
      drop_off_rate
      frustration_events
    }
  }
`;

export const CLICKSTREAM_STORAGE_TOTAL: TypedDocumentNode<{ getClickstreamStorage: { total_bytes: number; usage_share: number } }> = gql`
  query ClickstreamStorageTotal {
    getClickstreamStorage {
      total_bytes
      usage_share
    }
  }
`;

export const CLICKSTREAM_TRACKING_HEALTH: TypedDocumentNode<
  { getClickstreamTrackingHealth: ClickstreamTrackingHealth },
  QueryGetClickstreamTrackingHealthArgs
> = gql`
  query ClickstreamTrackingHealth($days: Int) {
    getClickstreamTrackingHealth(days: $days) {
      days
      config_version
      killed
      throttle
      platforms {
        platform
        status
        enabled
        last_event_at
        batches
        received
        stored
        bytes
        dropped { key count }
      }
      versions_last_24h { platform app_version config_version schema_version events }
    }
  }
`;
