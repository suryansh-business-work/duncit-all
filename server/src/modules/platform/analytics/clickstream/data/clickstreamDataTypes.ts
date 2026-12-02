import type { AnalyticsCollection } from './analyticsCollection';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { HEATMAP_EVENTS } from '../heatmap/clickstreamHeatmap.grid';
import { HeatmapCellModel, ScrollDepthCellModel } from '../heatmap/clickstreamHeatmap.model';
import { NETWORK_FIELDS, POSITION_FIELDS } from '../ingest/clickstreamMicro';
import { RecordingModel, ReplayChunkModel } from '../replay/clickstreamReplay.model';
import { ClickstreamIngestStatModel } from '../runtime/clickstreamRuntime.model';
import { ConversionDailyModel, DailySummaryModel, InsightSnapshotModel } from '../scheduler/clickstreamAggregates.model';

/**
 * Every kind of analytics data the clickstream stores, and exactly where
 * (spec §14–15). Bulk deletion, retention cleanup and the storage dashboard
 * all read this one list, so nothing outside it can ever be deleted through
 * them: no user account, payment, booking, lead or other business record is
 * in it, and no code path here takes a model from anywhere else.
 *
 * `unset` types remove fields from events instead of the events themselves —
 * deleting Network Metadata keeps the click, without its network type.
 */

export type TimeField = { kind: 'DATE'; field: string } | { kind: 'YMD'; field: string };

export interface ClickstreamDataType {
  key: string;
  /** The retention policy that governs it (clickstreamConfig.defaults.ts DEFAULT_RETENTION). */
  retention: string;
  model: AnalyticsCollection;
  time: TimeField;
  /** Restricts the collection to this type's rows. */
  base: Record<string, unknown>;
  /** Removes these fields instead of deleting the row. */
  unset?: readonly string[];
  /** Rows point at private files that go with them. */
  files?: 'CHUNK' | 'RECORDING';
  /** Which filters apply: event-level filters only make sense on events. */
  eventFilters: boolean;
  description: string;
}

const microPaths = (fields: readonly string[]) => fields.map((field) => `micro.${field}`);

const NEW_CLASSES = ['RAW', 'PERFORMANCE', 'ERROR'];

export const CLICKSTREAM_DATA_TYPES: readonly ClickstreamDataType[] = [
  {
    key: 'raw_clickstream', retention: 'raw_clickstream', model: AppEventModel, time: { kind: 'DATE', field: 'occurred_at' },
    base: { data_class: 'RAW' }, eventFilters: true, description: 'Micro-level interaction, visibility, scroll, navigation, form and business events',
  },
  {
    key: 'basic_events', retention: 'basic_events', model: AppEventModel, time: { kind: 'DATE', field: 'occurred_at' },
    base: { $or: [{ data_class: 'BASIC' }, { data_class: { $exists: false } }] }, eventFilters: true,
    description: 'Screen views, clicks, search and app lifecycle — what the Analytics console has always shown',
  },
  {
    key: 'performance_logs', retention: 'performance_logs', model: AppEventModel, time: { kind: 'DATE', field: 'occurred_at' },
    base: { data_class: 'PERFORMANCE' }, eventFilters: true, description: 'Screen loads, slow calls, freezes and frame drops',
  },
  {
    key: 'error_logs', retention: 'error_sessions', model: AppEventModel, time: { kind: 'DATE', field: 'occurred_at' },
    base: { data_class: 'ERROR' }, eventFilters: true, description: 'Crashes, render errors and network failures',
  },
  {
    key: 'heatmap_raw', retention: 'heatmap_raw', model: AppEventModel, time: { kind: 'DATE', field: 'occurred_at' },
    base: { event_name: { $in: HEATMAP_EVENTS }, 'micro.x': { $exists: true }, data_class: { $in: [...NEW_CLASSES, 'BASIC'] } },
    unset: microPaths(POSITION_FIELDS), eventFilters: true, description: 'Touch positions on events (the events stay, without where they landed)',
  },
  {
    key: 'network_metadata', retention: 'network_metadata', model: AppEventModel, time: { kind: 'DATE', field: 'occurred_at' },
    base: { 'micro.network_type': { $exists: true } }, unset: microPaths(NETWORK_FIELDS), eventFilters: true,
    description: 'Network type on events (the events stay)',
  },
  {
    key: 'session_metadata', retention: 'session_metadata', model: AppSessionModel, time: { kind: 'DATE', field: 'started_at' },
    base: {}, eventFilters: false, description: 'Session rollups: start, end, length, entry and exit screens',
  },
  {
    key: 'session_replays', retention: 'session_replay', model: ReplayChunkModel, time: { kind: 'DATE', field: 'started_at' },
    base: { kind: 'DOM' }, files: 'CHUNK', eventFilters: false, description: 'mWeb DOM replay chunks and their files',
  },
  {
    key: 'ui_snapshots', retention: 'ui_snapshots', model: ReplayChunkModel, time: { kind: 'DATE', field: 'started_at' },
    base: { kind: { $in: ['UI_STATE', 'SNAPSHOT'] } }, files: 'CHUNK', eventFilters: false, description: 'App UI state deltas and hierarchy snapshots, and their files',
  },
  {
    key: 'screen_recordings', retention: 'screen_recordings', model: RecordingModel, time: { kind: 'DATE', field: 'started_at' },
    base: {}, files: 'RECORDING', eventFilters: false, description: 'Screen-recording frames and their files',
  },
  {
    key: 'heatmap_aggregates', retention: 'heatmap_aggregates', model: HeatmapCellModel, time: { kind: 'YMD', field: 'date' },
    base: {}, eventFilters: false, description: 'Precomputed heatmap cells',
  },
  {
    key: 'scroll_aggregates', retention: 'heatmap_aggregates', model: ScrollDepthCellModel, time: { kind: 'YMD', field: 'date' },
    base: {}, eventFilters: false, description: 'Precomputed scroll-depth bands',
  },
  {
    key: 'aggregated_analytics', retention: 'daily_summary', model: ClickstreamIngestStatModel, time: { kind: 'YMD', field: 'date' },
    base: {}, eventFilters: false, description: 'Daily ingestion counters per platform',
  },
  {
    key: 'daily_summaries', retention: 'daily_summary', model: DailySummaryModel, time: { kind: 'YMD', field: 'date' },
    base: {}, eventFilters: false, description: 'Daily analytics summary per platform',
  },
  {
    key: 'conversion_aggregates', retention: 'conversion_aggregates', model: ConversionDailyModel, time: { kind: 'YMD', field: 'date' },
    base: {}, eventFilters: false, description: 'Daily booking funnel with server-verified joins and payments',
  },
  {
    key: 'behaviour_intelligence', retention: 'daily_summary', model: InsightSnapshotModel, time: { kind: 'YMD', field: 'date' },
    base: {}, eventFilters: false, description: 'Behaviour Intelligence findings saved by the nightly job',
  },
];

/** Asked for in the spec but never stored: computed on request, so there is nothing to delete or keep. */
export const COMPUTED_ON_REQUEST: readonly { key: string; description: string }[] = [
  { key: 'temporary_exports', description: 'Exports are answered directly and never written to disk.' },
];

export const DATA_TYPE_BY_KEY: ReadonlyMap<string, ClickstreamDataType> = new Map(CLICKSTREAM_DATA_TYPES.map((type) => [type.key, type]));
