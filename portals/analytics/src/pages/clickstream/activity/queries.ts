import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamExport,
  ClickstreamGlobalActivity,
  ClickstreamJourney,
  ClickstreamLiveActivity,
  ClickstreamUserActivity,
  QueryExportClickstreamDataArgs,
  QueryGetClickstreamGlobalActivityArgs,
  QueryGetClickstreamLiveActivityArgs,
  QueryGetClickstreamUserActivityArgs,
  QueryGetClickstreamUserJourneyArgs,
} from '@duncit/gql-types';

export type { ClickstreamEvent } from '@duncit/gql-types';

/** What a stored event shows in a table or a list. */
const EVENT_FIELDS = `
  id
  event_name
  category
  occurred_at
  user_id
  session_id
  platform
  app_version
  screen_name
  component_id
  label
  duration_ms
  action_status
  error_code
`;

export const CLICKSTREAM_LIVE: TypedDocumentNode<{ getClickstreamLiveActivity: ClickstreamLiveActivity }, QueryGetClickstreamLiveActivityArgs> = gql`
  query ClickstreamLiveActivity($minutes: Int, $limit: Int, $filter: ClickstreamFilterInput) {
    getClickstreamLiveActivity(minutes: $minutes, limit: $limit, filter: $filter) {
      since
      active_sessions
      events { ${EVENT_FIELDS} }
    }
  }
`;

export const CLICKSTREAM_USER_ACTIVITY: TypedDocumentNode<{ getClickstreamUserActivity: ClickstreamUserActivity }, QueryGetClickstreamUserActivityArgs> = gql`
  query ClickstreamUserActivity($user_id: ID!, $filter: ClickstreamFilterInput, $limit: Int, $reason: String!) {
    getClickstreamUserActivity(user_id: $user_id, filter: $filter, limit: $limit, reason: $reason) {
      total_events
      sessions
      first_at
      last_at
      by_event { key count }
      events { ${EVENT_FIELDS} }
    }
  }
`;

export const CLICKSTREAM_GLOBAL_ACTIVITY: TypedDocumentNode<{ getClickstreamGlobalActivity: ClickstreamGlobalActivity }, QueryGetClickstreamGlobalActivityArgs> = gql`
  query ClickstreamGlobalActivity($filter: ClickstreamFilterInput) {
    getClickstreamGlobalActivity(filter: $filter) {
      granularity
      buckets { bucket total by_category { key count } }
    }
  }
`;

export const CLICKSTREAM_EVENTS_PAGE = gql`
  query ClickstreamEventsPage($filter: ClickstreamFilterInput, $page: Int, $page_size: Int) {
    queryClickstreamEvents(filter: $filter, page: $page, page_size: $page_size) {
      total
      rows: events { ${EVENT_FIELDS} }
    }
  }
`;

export const CLICKSTREAM_EXPORT: TypedDocumentNode<{ exportClickstreamData: ClickstreamExport }, QueryExportClickstreamDataArgs> = gql`
  query ClickstreamExport($filter: ClickstreamFilterInput, $format: String!, $limit: Int, $reason: String!) {
    exportClickstreamData(filter: $filter, format: $format, limit: $limit, reason: $reason) {
      format
      rows
      truncated
      content
    }
  }
`;

export const CLICKSTREAM_JOURNEY: TypedDocumentNode<{ getClickstreamUserJourney: ClickstreamJourney }, QueryGetClickstreamUserJourneyArgs> = gql`
  query ClickstreamJourney($user_id: ID, $filter: ClickstreamFilterInput, $reason: String) {
    getClickstreamUserJourney(user_id: $user_id, filter: $filter, reason: $reason) {
      sessions {
        session_id
        platform
        started_at
        ended_at
        truncated
        steps { screen event_name at duration_ms }
      }
      transitions { from to count }
      exit_screens { key count }
    }
  }
`;
