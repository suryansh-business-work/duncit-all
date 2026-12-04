import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { TimelineItem } from '../../product/EventTimeline';
import { asDuration, platformLabel, type Translate } from '../common/format';
import type { ClickstreamEvent } from './queries';

/** A stored event as one line of the shared Product timeline. */
export const toTimelineItem = (event: Pick<ClickstreamEvent, 'id' | 'occurred_at' | 'event_name' | 'screen_name' | 'label' | 'component_id' | 'duration_ms'>): TimelineItem => ({
  id: event.id,
  at: event.occurred_at,
  event: event.event_name,
  screen: event.screen_name,
  label: event.label || event.component_id,
  source: 'CLIENT',
  durationMs: event.duration_ms,
});

const fixed = { sortable: false, filterable: false } as const;

/** The Event Explorer table. Paged on the server, so it neither sorts nor filters by column. */
export const eventColumns = (t: Translate, formatDateTime: (date: Date | string) => string): Array<DuncitColumn<ClickstreamEvent>> => [
  dateColumn<ClickstreamEvent>({ field: 'occurred_at', headerName: t('analytics.clickstream.col.when'), hide: false, width: 180, formatDate: formatDateTime, ...fixed }),
  { field: 'event_name', headerName: t('analytics.clickstream.col.event'), type: 'text', flex: 1, minWidth: 150, ...fixed },
  { field: 'category', headerName: t('analytics.clickstream.col.category'), type: 'text', width: 130, ...fixed },
  { field: 'screen_name', headerName: t('analytics.clickstream.col.screen'), type: 'text', flex: 1, minWidth: 140, ...fixed },
  { field: 'component_id', headerName: t('analytics.clickstream.col.component'), type: 'text', flex: 1, minWidth: 140, ...fixed },
  { field: 'platform', headerName: t('analytics.clickstream.col.platform'), type: 'text', width: 110, ...fixed, cellRenderer: (row) => platformLabel(row.platform, t) },
  { field: 'app_version', headerName: t('analytics.clickstream.col.appVersion'), type: 'text', width: 110, ...fixed },
  { field: 'duration_ms', headerName: t('analytics.clickstream.col.duration'), type: 'number', width: 110, ...fixed, cellRenderer: (row) => asDuration(row.duration_ms) },
  { field: 'error_code', headerName: t('analytics.clickstream.col.errorCode'), type: 'text', width: 130, ...fixed },
];
