import type { ArgDoc, FieldDocs } from '../field-docs';

/**
 * Clickstream & Behaviour: where ids come from and the limits the console
 * enforces, so an agent asks narrow, paged questions and never guesses an id.
 */

const USER = 'A member id (users search). Reading one person is audited: give a reason.';
const SESSION = 'A session id from clickstream_list_sessions or an event row.';
const REASON: ArgDoc = { text: 'Why — kept in the audit log.', minLength: 3, maxLength: 500 };
const PAGE: ArgDoc = { text: 'Page, from 1.', minimum: 1, maximum: 10_000 };
const PAGE_SIZE: ArgDoc = { text: 'Rows a page. Default 50.', minimum: 1, maximum: 100 };
const LIMIT: ArgDoc = { text: 'How many. Default 50.', minimum: 1, maximum: 200 };
const SCREEN = 'A screen name: an app route (PodDetails) or an mWeb path with ids as :id (/pods/:id). See clickstream_get_screen_performance.';

const filter = {
  'filter.days': { text: 'The last N days. Default 30.', minimum: 1, maximum: 730 },
  'filter.from': 'Start, ISO 8601 (use with to instead of days).',
  'filter.to': 'End, ISO 8601.',
  'filter.platform': 'android, ios, web, mweb, crm_android or crm_ios.',
  'filter.user_id': USER,
  'filter.session_id': SESSION,
  'filter.screen_name': SCREEN,
  'filter.component_id': 'A component id (the test id) from clickstream_get_component_performance.',
  'filter.event_names': 'Event names from clickstream_get_event_registry.',
} as const;

export const CLICKSTREAM_DOCS: FieldDocs = {
  'QUERY:getClickstreamOverview': { args: filter },
  'QUERY:queryClickstreamEvents': { args: { ...filter, page: PAGE, page_size: PAGE_SIZE } },
  'QUERY:getClickstreamLiveActivity': { args: { ...filter, minutes: { text: 'How far back. Default 5.', minimum: 1, maximum: 60 }, limit: LIMIT } },
  'QUERY:getClickstreamUserActivity': { args: { ...filter, user_id: USER, reason: REASON, limit: { text: 'Newest events to include. Default 100.', minimum: 1, maximum: 300 } } },
  'QUERY:getClickstreamUserJourney': { args: { ...filter, user_id: USER, reason: REASON } },
  'QUERY:getClickstreamUserInterests': { args: { ...filter, user_id: USER, reason: REASON } },
  'QUERY:getClickstreamIgnoredContent': { args: { ...filter, user_id: USER, reason: REASON, limit: LIMIT, entity_type: 'pod, club, host, venue, ad, banner…' } },
  'QUERY:getClickstreamComponentPerformance': { args: { ...filter, limit: LIMIT } },
  'QUERY:getClickstreamScreenPerformance': { args: { ...filter, limit: LIMIT } },
  'QUERY:getClickstreamHeatmap': { args: { ...filter, screen: SCREEN, layout_key: 'From clickstream_list_heatmaps; the busiest layout when left out.' } },
  'QUERY:listClickstreamHeatmaps': { args: { ...filter, screen: SCREEN, limit: LIMIT } },
  'QUERY:listClickstreamSessions': { args: { ...filter, page: PAGE, page_size: PAGE_SIZE } },
  'QUERY:getClickstreamSession': { args: { session_id: SESSION, reason: REASON } },
  'QUERY:getClickstreamSessionTimeline': { args: { session_id: SESSION, reason: REASON } },
  'QUERY:getClickstreamSessionReplay': { args: { session_id: SESSION, reason: REASON } },
  'QUERY:getClickstreamRecording': { args: { id: 'A recording id from clickstream_list_recordings.', reason: REASON } },
  'QUERY:getClickstreamDeletionStatus': { args: { job_id: 'The job id clickstream_bulk_delete answered with.' } },
  'QUERY:getClickstreamJobHistory': { args: { job_key: 'A job key from clickstream_list_scheduler_jobs.', page: PAGE, page_size: PAGE_SIZE } },
  'QUERY:getClickstreamAuditLogs': { args: { page: PAGE, page_size: PAGE_SIZE } },
  'QUERY:exportClickstreamData': { args: { ...filter, reason: REASON, limit: { text: 'Rows, newest first. Default 10000.', minimum: 1, maximum: 10_000 } } },
  'QUERY:previewClickstreamDelete': {
    args: {
      'input.data_types': 'Keys from clickstream_list_data_types.',
      'input.date': 'YYYY-MM-DD, for BEFORE, AFTER and ON_DATE.',
      'input.older_than_days': { text: 'For OLDER_THAN.', minimum: 1, maximum: 3_650 },
      'input.user_id': USER,
    },
  },
  'MUTATION:bulkClickstreamDelete': { args: { preview_id: 'The preview_id of clickstream_preview_delete, within 30 minutes.', reason: REASON } },
  'MUTATION:toggleClickstreamFeature': { args: { 'input.key': 'A switch key from clickstream_list_features.', 'input.reason': REASON } },
  'MUTATION:emergencyDisableClickstream': { args: { reason: REASON } },
  'MUTATION:saveClickstreamRule': { args: { 'input.reason': REASON } },
  'MUTATION:replicateClickstreamSession': { args: { session_id: SESSION } },
  'MUTATION:reproduceClickstreamError': { args: { session_id: SESSION } },
  'MUTATION:runClickstreamJob': { args: { job_key: 'A job key from clickstream_list_scheduler_jobs.' } },
  'MUTATION:manageClickstreamScheduler': { args: { 'input.key': 'A job key from clickstream_list_scheduler_jobs.', 'input.reason': REASON } },
};
