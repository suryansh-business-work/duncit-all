import { analyticsAggregation, dataCompression, funnelCalculation, heatmapAggregation, intelligenceProcessing, retentionAnalysis } from './clickstreamJobs.aggregate';
import { orphanedFileCleanup, retentionJob } from './clickstreamJobs.cleanup';
import { dataConsistencyValidation, storageQuotaEnforcement, storageThresholdMonitoring } from './clickstreamJobs.monitor';
import type { ClickstreamJobDefinition } from './clickstreamJobs.types';

/**
 * Every scheduled clickstream job (spec §16), with the switch that must be on
 * for it to run and its default schedule. Expensive jobs default to the quiet
 * hours (02:00–06:00 in the job's zone); every value is editable in Analytics ›
 * Clickstream & Behaviour › Scheduler & Audit.
 */

const NIGHT = { start: '02:00', end: '06:00' } as const;

export const CLICKSTREAM_JOBS: readonly ClickstreamJobDefinition[] = [
  {
    key: 'expired_data_cleanup', label: 'Expired data cleanup', description: 'Every data type past its retention policy.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'DAILY', time_of_day: '02:30' }, window: NIGHT, run: retentionJob([]),
  },
  {
    key: 'raw_event_cleanup', label: 'Raw event cleanup', description: 'Raw, performance and error events past their retention.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'DAILY', time_of_day: '03:00' }, window: NIGHT,
    run: retentionJob(['raw_clickstream', 'performance_logs', 'error_sessions', 'heatmap_raw']),
  },
  {
    key: 'session_replay_cleanup', label: 'Session replay cleanup', description: 'DOM replay chunks and their files past retention.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'HOURLY', minute: 10 }, run: retentionJob(['session_replay']),
  },
  {
    key: 'screen_recording_cleanup', label: 'Screen recording cleanup', description: 'Screen recordings and their frames past retention.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'HOURLY', minute: 20 }, run: retentionJob(['screen_recordings']),
  },
  {
    key: 'snapshot_cleanup', label: 'Snapshot cleanup', description: 'App UI state deltas and hierarchy snapshots past retention.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'HOURLY', minute: 30 }, run: retentionJob(['ui_snapshots']),
  },
  {
    key: 'network_log_cleanup', label: 'Network metadata cleanup', description: 'Network type removed from events past its retention.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'DAILY', time_of_day: '03:30' }, window: NIGHT, run: retentionJob(['network_metadata']),
  },
  {
    key: 'partition_cleanup', label: 'Aggregate cleanup', description: 'Daily rollups (heatmaps, summaries, conversions, ingestion counters) past their retention.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'WEEKLY', weekday: 0, time_of_day: '04:00' }, window: NIGHT,
    run: retentionJob(['heatmap_aggregates', 'daily_summary', 'conversion_aggregates']),
  },
  {
    key: 'orphaned_file_cleanup', label: 'Orphaned file cleanup', description: 'Clickstream files no row refers to any more.',
    feature: 'auto_retention_cleanup', schedule: { kind: 'DAILY', time_of_day: '04:30' }, window: NIGHT, run: orphanedFileCleanup,
  },
  {
    key: 'heatmap_aggregation', label: 'Heatmap aggregation', description: 'Heatmap cells and scroll bands for yesterday and today.',
    feature: 'heatmap_processing', schedule: { kind: 'EVERY_MINUTES', every_minutes: 30 }, run: heatmapAggregation,
  },
  {
    key: 'analytics_aggregation', label: 'Analytics aggregation', description: 'The daily summary per platform for yesterday and today.',
    feature: 'auto_aggregation', schedule: { kind: 'HOURLY', minute: 5 }, run: analyticsAggregation,
  },
  {
    key: 'funnel_calculation', label: 'Funnel calculation', description: 'The daily booking funnel with server-verified joins and payments.',
    feature: 'auto_aggregation', schedule: { kind: 'HOURLY', minute: 15 }, run: funnelCalculation,
  },
  {
    key: 'data_compression', label: 'Data compression', description: 'Heatmap cells older than 90 days folded into weekly rows.',
    feature: 'auto_compression', schedule: { kind: 'DAILY', time_of_day: '05:00' }, window: NIGHT, run: dataCompression,
  },
  {
    key: 'storage_threshold_monitoring', label: 'Storage threshold monitoring', description: 'Pauses low-priority collection over the warning and critical levels.',
    feature: null, schedule: { kind: 'EVERY_MINUTES', every_minutes: 10 }, run: storageThresholdMonitoring,
  },
  {
    key: 'storage_quota_enforcement', label: 'Storage quota enforcement', description: 'Frees room over the critical level, recordings first.',
    feature: 'threshold_cleanup', schedule: { kind: 'HOURLY', minute: 45 }, run: storageQuotaEnforcement,
  },
  {
    key: 'behaviour_intelligence_processing', label: 'Behaviour intelligence', description: 'Saves the last seven days of findings.',
    feature: 'behaviour_intelligence', schedule: { kind: 'DAILY', time_of_day: '05:30' }, window: NIGHT, run: intelligenceProcessing,
  },
  {
    key: 'retention_analysis', label: 'Retention analysis', description: 'Saves weekly cohort retention.',
    feature: 'auto_aggregation', schedule: { kind: 'WEEKLY', weekday: 1, time_of_day: '05:45' }, window: NIGHT, run: retentionAnalysis,
  },
  {
    key: 'data_consistency_validation', label: 'Data consistency validation', description: 'Checks rows, files and counters agree, and reports what does not.',
    feature: null, schedule: { kind: 'DAILY', time_of_day: '05:15' }, window: NIGHT, run: dataConsistencyValidation,
  },
];

export const JOB_BY_KEY: ReadonlyMap<string, ClickstreamJobDefinition> = new Map(CLICKSTREAM_JOBS.map((job) => [job.key, job]));
