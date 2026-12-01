import type { PageCopy } from './types';

/** Duncit Intel. Connectors are named by the data; sources, statuses and states are named here. */
export const INTEL_COPY: PageCopy = {
  kpis: {
    itl_documents: { title: 'analytics.kpi.itlDocuments', hint: 'analytics.kpi.itlDocumentsHint' },
    itl_documents_new: { title: 'analytics.kpi.itlDocumentsNew', hint: 'analytics.kpi.itlDocumentsNewHint' },
    itl_documents_failed: { title: 'analytics.kpi.itlDocumentsFailed', hint: 'analytics.kpi.itlDocumentsFailedHint' },
    itl_questions: { title: 'analytics.kpi.itlQuestions', hint: 'analytics.kpi.itlQuestionsHint' },
    itl_people: { title: 'analytics.kpi.itlPeople', hint: 'analytics.kpi.itlPeopleHint' },
    itl_failed_answers: { title: 'analytics.kpi.itlFailedAnswers', hint: 'analytics.kpi.itlFailedAnswersHint' },
    itl_syncs: { title: 'analytics.kpi.itlSyncs', hint: 'analytics.kpi.itlSyncsHint' },
    itl_sync_success_rate: { title: 'analytics.kpi.itlSyncSuccessRate', hint: 'analytics.kpi.itlSyncSuccessRateHint' },
    itl_sync_time: { title: 'analytics.kpi.itlSyncTime', hint: 'analytics.kpi.itlSyncTimeHint' },
    itl_approvals: { title: 'analytics.kpi.itlApprovals', hint: 'analytics.kpi.itlApprovalsHint' },
    itl_approvals_pending: { title: 'analytics.kpi.itlApprovalsPending', hint: 'analytics.kpi.itlApprovalsPendingHint' },
    itl_connectors_error: { title: 'analytics.kpi.itlConnectorsError', hint: 'analytics.kpi.itlConnectorsErrorHint' },
  },
  trends: {
    itl_use: { title: 'analytics.trend.itlUse', hint: 'analytics.trend.itlUseHint' },
    itl_syncs: { title: 'analytics.trend.itlSyncs', hint: 'analytics.trend.itlSyncsHint' },
    itl_documents_new: { title: 'analytics.trend.itlDocumentsNew', hint: 'analytics.trend.itlDocumentsNewHint' },
  },
  series: {
    itl_sync_ok: 'analytics.series.itlSyncOk',
    itl_sync_failed: 'analytics.series.itlSyncFailed',
  },
  breakdowns: {
    itl_docs_by_source: 'analytics.breakdown.itlDocsBySource',
    itl_docs_by_scope: 'analytics.breakdown.itlDocsByScope',
    itl_run_results: 'analytics.breakdown.itlRunResults',
    itl_approval_status: 'analytics.breakdown.itlApprovalStatus',
    itl_files: 'analytics.breakdown.itlFiles',
    itl_connector_states: 'analytics.breakdown.itlConnectorStates',
  },
  slices: {
    itl_docs_by_source: {
      MONGODB: 'analytics.slice.itlMongodb',
      MCP: 'analytics.slice.itlMcp',
      GITHUB: 'analytics.slice.itlGithub',
      SLACK: 'analytics.slice.itlSlack',
      GMAIL: 'analytics.slice.itlGmail',
      MEDIA: 'analytics.slice.itlMedia',
      COMPETITORS: 'analytics.slice.itlCompetitors',
    },
    itl_docs_by_scope: {
      STAGING: 'analytics.slice.itlStaging',
      PRODUCTION: 'analytics.slice.itlProduction',
      SHARED: 'analytics.slice.itlShared',
    },
    itl_run_results: {
      SUCCESS: 'analytics.slice.itlRunSuccess',
      PARTIAL: 'analytics.slice.itlRunPartial',
      FAILED: 'analytics.slice.itlRunFailed',
      SKIPPED: 'analytics.slice.itlRunSkipped',
      QUEUED: 'analytics.slice.itlRunQueued',
      RUNNING: 'analytics.slice.itlRunRunning',
    },
    itl_approval_status: {
      PENDING: 'analytics.slice.itlApprovalPending',
      EXECUTING: 'analytics.slice.itlApprovalExecuting',
      EXECUTED: 'analytics.slice.itlApprovalExecuted',
      FAILED: 'analytics.slice.itlApprovalFailed',
      REJECTED: 'analytics.slice.itlApprovalRejected',
      EXPIRED: 'analytics.slice.itlApprovalExpired',
    },
    itl_files: {
      INDEXED: 'analytics.slice.itlFileIndexed',
      PENDING: 'analytics.slice.itlFilePending',
      INDEXING: 'analytics.slice.itlFileIndexing',
      FAILED: 'analytics.slice.itlFileFailed',
      SKIPPED: 'analytics.slice.itlFileSkipped',
    },
    itl_connector_states: {
      OK: 'analytics.slice.itlConnectorOk',
      SYNCING: 'analytics.slice.itlConnectorSyncing',
      IDLE: 'analytics.slice.itlConnectorIdle',
      ERROR: 'analytics.slice.itlConnectorError',
    },
  },
  leaderboards: {
    itl_top_connectors: {
      title: 'analytics.leaderboard.itlTopConnectors',
      hint: 'analytics.leaderboard.itlTopConnectorsHint',
      name: 'analytics.leaderboard.itlConnector',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    itl_connector_documents: 'analytics.leaderboard.itlConnectorDocuments',
    itl_connector_runs: 'analytics.leaderboard.itlConnectorRuns',
    itl_connector_failed: 'analytics.leaderboard.itlConnectorFailed',
    itl_connector_written: 'analytics.leaderboard.itlConnectorWritten',
    itl_connector_time: 'analytics.leaderboard.itlConnectorTime',
  },
};
