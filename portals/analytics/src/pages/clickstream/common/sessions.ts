import { gql } from '@apollo/client';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { ClickstreamSessionRow } from '@duncit/gql-types';
import { asCount, asDuration, platformLabel, type Translate } from './format';

export type { ClickstreamSessionRow } from '@duncit/gql-types';

/** One page of sessions, the list aliased to `rows` for the table bridge. */
export const CLICKSTREAM_SESSIONS_PAGE = gql`
  query ClickstreamSessionsPage(
    $filter: ClickstreamFilterInput
    $has_replay: Boolean
    $has_recording: Boolean
    $has_errors: Boolean
    $has_frustration: Boolean
    $page: Int
    $page_size: Int
  ) {
    listClickstreamSessions(
      filter: $filter
      has_replay: $has_replay
      has_recording: $has_recording
      has_errors: $has_errors
      has_frustration: $has_frustration
      page: $page
      page_size: $page_size
    ) {
      total
      rows: sessions {
        session_id
        user_id
        platform
        app_version
        device_type
        started_at
        ended_at
        duration_ms
        events
        screen_views
        errors
        frustrations
        entry_screen
        exit_screen
        has_replay
        has_recording
      }
    }
  }
`;

const fixed = { sortable: false, filterable: false } as const;

/** The sessions table, the same on the Activity Explorer and Sessions & Recordings. */
export const sessionColumns = (t: Translate, formatDateTime: (date: Date | string) => string): Array<DuncitColumn<ClickstreamSessionRow>> => [
  dateColumn<ClickstreamSessionRow>({ field: 'started_at', headerName: t('analytics.clickstream.col.started'), hide: false, width: 180, formatDate: formatDateTime, ...fixed }),
  { field: 'platform', headerName: t('analytics.clickstream.col.platform'), type: 'text', width: 120, ...fixed, cellRenderer: (row) => platformLabel(row.platform, t) },
  { field: 'app_version', headerName: t('analytics.clickstream.col.appVersion'), type: 'text', width: 110, ...fixed },
  { field: 'duration_ms', headerName: t('analytics.clickstream.col.duration'), type: 'number', width: 110, ...fixed, cellRenderer: (row) => asDuration(row.duration_ms) },
  { field: 'events', headerName: t('analytics.clickstream.col.events'), type: 'number', width: 90, ...fixed, cellRenderer: (row) => asCount(row.events) },
  { field: 'errors', headerName: t('analytics.clickstream.col.errors'), type: 'number', width: 90, ...fixed },
  { field: 'frustrations', headerName: t('analytics.clickstream.col.frustrations'), type: 'number', width: 110, ...fixed },
  { field: 'entry_screen', headerName: t('analytics.clickstream.col.entryScreen'), type: 'text', flex: 1, minWidth: 150, ...fixed },
  { field: 'exit_screen', headerName: t('analytics.clickstream.col.exitScreen'), type: 'text', flex: 1, minWidth: 150, ...fixed },
  {
    field: 'has_replay',
    headerName: t('analytics.clickstream.col.replay'),
    type: 'text',
    width: 100,
    ...fixed,
    cellRenderer: (row) => t(row.has_replay ? 'analytics.clickstream.yes' : 'analytics.clickstream.no'),
  },
];
