import type { PageCopy } from './types';

/** Speech Intelligence. Features, consoles and languages are named by the data; the rest here. */
export const SPEECH_COPY: PageCopy = {
  kpis: {
    spc_jobs: { title: 'analytics.kpi.spcJobs', hint: 'analytics.kpi.spcJobsHint' },
    spc_completed: { title: 'analytics.kpi.spcCompleted', hint: 'analytics.kpi.spcCompletedHint' },
    spc_failed: { title: 'analytics.kpi.spcFailed', hint: 'analytics.kpi.spcFailedHint' },
    spc_failure_rate: { title: 'analytics.kpi.spcFailureRate', hint: 'analytics.kpi.spcFailureRateHint' },
    spc_minutes: { title: 'analytics.kpi.spcMinutes', hint: 'analytics.kpi.spcMinutesHint' },
    spc_processing_time: { title: 'analytics.kpi.spcProcessingTime', hint: 'analytics.kpi.spcProcessingTimeHint' },
    spc_speed: { title: 'analytics.kpi.spcSpeed', hint: 'analytics.kpi.spcSpeedHint' },
    spc_wait: { title: 'analytics.kpi.spcWait', hint: 'analytics.kpi.spcWaitHint' },
    spc_cached: { title: 'analytics.kpi.spcCached', hint: 'analytics.kpi.spcCachedHint' },
    spc_active: { title: 'analytics.kpi.spcActive', hint: 'analytics.kpi.spcActiveHint' },
    spc_analyses: { title: 'analytics.kpi.spcAnalyses', hint: 'analytics.kpi.spcAnalysesHint' },
    spc_analyses_failed: { title: 'analytics.kpi.spcAnalysesFailed', hint: 'analytics.kpi.spcAnalysesFailedHint' },
  },
  trends: {
    spc_results: { title: 'analytics.trend.spcResults', hint: 'analytics.trend.spcResultsHint' },
    spc_minutes: { title: 'analytics.trend.spcMinutes', hint: 'analytics.trend.spcMinutesHint' },
    spc_analyses: { title: 'analytics.trend.spcAnalyses', hint: 'analytics.trend.spcAnalysesHint' },
  },
  series: {
    spc_cancelled: 'analytics.series.spcCancelled',
  },
  breakdowns: {
    spc_by_status: 'analytics.breakdown.spcByStatus',
    spc_by_provider: 'analytics.breakdown.spcByProvider',
    spc_by_language: 'analytics.breakdown.spcByLanguage',
    spc_by_portal: 'analytics.breakdown.spcByPortal',
    spc_errors: 'analytics.breakdown.spcErrors',
  },
  slices: {
    spc_by_status: {
      QUEUED: 'analytics.slice.spcQueued',
      PREPROCESSING: 'analytics.slice.spcPreprocessing',
      TRANSCRIBING: 'analytics.slice.spcTranscribing',
      DIARIZING: 'analytics.slice.spcDiarizing',
      ANALYZING: 'analytics.slice.spcAnalyzing',
      COMPLETED: 'analytics.slice.spcCompleted',
      FAILED: 'analytics.slice.spcFailed',
      CANCELLED: 'analytics.slice.spcCancelled',
    },
    spc_by_provider: {
      LOCAL_WHISPER: 'analytics.slice.spcLocalWhisper',
      SARVAM: 'analytics.slice.spcSarvam',
      OPENAI: 'analytics.slice.spcOpenai',
    },
    spc_errors: {
      NO_PROVIDER: 'analytics.slice.spcNoProvider',
      INTEGRATION_OFF: 'analytics.slice.spcIntegrationOff',
      MEDIA_UNAVAILABLE: 'analytics.slice.spcMediaUnavailable',
      FILE_TOO_LARGE: 'analytics.slice.spcFileTooLarge',
      DURATION_LIMIT: 'analytics.slice.spcDurationLimit',
      UNSUPPORTED_MEDIA: 'analytics.slice.spcUnsupportedMedia',
      NOTHING_HEARD: 'analytics.slice.spcNothingHeard',
      PROVIDER_UNAVAILABLE: 'analytics.slice.spcProviderUnavailable',
      PROVIDER_REJECTED: 'analytics.slice.spcProviderRejected',
      TIMED_OUT: 'analytics.slice.spcTimedOut',
      QUEUE_FULL: 'analytics.slice.spcQueueFull',
      INTERNAL: 'analytics.slice.spcInternal',
    },
  },
  leaderboards: {
    spc_top_features: {
      title: 'analytics.leaderboard.spcTopFeatures',
      hint: 'analytics.leaderboard.spcTopFeaturesHint',
      name: 'analytics.leaderboard.spcFeature',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    spc_feature_jobs: 'analytics.leaderboard.spcFeatureJobs',
    spc_feature_completed: 'analytics.leaderboard.spcFeatureCompleted',
    spc_feature_failed: 'analytics.leaderboard.spcFeatureFailed',
    spc_feature_minutes: 'analytics.leaderboard.spcFeatureMinutes',
    spc_feature_time: 'analytics.leaderboard.spcFeatureTime',
  },
};
