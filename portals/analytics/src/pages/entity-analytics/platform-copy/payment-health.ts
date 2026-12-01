import type { PageCopy } from './types';

/** Money > Payment Health. Failure reasons and pods are named by the data; outcomes and statuses are named here. */
export const PAYMENT_HEALTH_COPY: PageCopy = {
  kpis: {
    pmt_started: { title: 'analytics.kpi.pmtStarted', hint: 'analytics.kpi.pmtStartedHint' },
    pmt_completion_rate: { title: 'analytics.kpi.pmtCompletionRate', hint: 'analytics.kpi.pmtCompletionRateHint' },
    pmt_unbooked: { title: 'analytics.kpi.pmtUnbooked', hint: 'analytics.kpi.pmtUnbookedHint' },
    pmt_failed_cases: { title: 'analytics.kpi.pmtFailedCases', hint: 'analytics.kpi.pmtFailedCasesHint' },
    pmt_open_cases: { title: 'analytics.kpi.pmtOpenCases', hint: 'analytics.kpi.pmtOpenCasesHint' },
    pmt_resolve_days: { title: 'analytics.kpi.pmtResolveDays', hint: 'analytics.kpi.pmtResolveDaysHint' },
    pmt_webhook_errors: { title: 'analytics.kpi.pmtWebhookErrors', hint: 'analytics.kpi.pmtWebhookErrorsHint' },
    pmt_refunds: { title: 'analytics.kpi.pmtRefunds', hint: 'analytics.kpi.pmtRefundsHint' },
    pmt_refund_amount: { title: 'analytics.kpi.pmtRefundAmount', hint: 'analytics.kpi.pmtRefundAmountHint' },
    pmt_refund_time: { title: 'analytics.kpi.pmtRefundTime', hint: 'analytics.kpi.pmtRefundTimeHint' },
    pmt_refunds_pending: { title: 'analytics.kpi.pmtRefundsPending', hint: 'analytics.kpi.pmtRefundsPendingHint' },
    pmt_backouts_due: { title: 'analytics.kpi.pmtBackoutsDue', hint: 'analytics.kpi.pmtBackoutsDueHint' },
  },
  trends: {
    pmt_checkouts: { title: 'analytics.trend.pmtCheckouts', hint: 'analytics.trend.pmtCheckoutsHint' },
    pmt_trouble: { title: 'analytics.trend.pmtTrouble', hint: 'analytics.trend.pmtTroubleHint' },
    pmt_webhooks: { title: 'analytics.trend.pmtWebhooks', hint: 'analytics.trend.pmtWebhooksHint' },
  },
  series: {
    pmt_captured: 'analytics.series.pmtCaptured',
    pmt_unfinished: 'analytics.series.pmtUnfinished',
    pmt_webhooks_received: 'analytics.series.pmtWebhooksReceived',
  },
  breakdowns: {
    pmt_by_outcome: 'analytics.breakdown.pmtByOutcome',
    pmt_failure_reasons: 'analytics.breakdown.pmtFailureReasons',
    pmt_case_results: 'analytics.breakdown.pmtCaseResults',
    pmt_refund_status: 'analytics.breakdown.pmtRefundStatus',
    pmt_refund_sources: 'analytics.breakdown.pmtRefundSources',
    pmt_backout_status: 'analytics.breakdown.pmtBackoutStatus',
  },
  slices: {
    pmt_by_outcome: {
      SUCCESS: 'analytics.slice.pmtOutcomeSuccess',
      REFUNDED: 'analytics.slice.pmtOutcomeRefunded',
      FAILED: 'analytics.slice.pmtOutcomeFailed',
      PENDING: 'analytics.slice.pmtOutcomePending',
      UNBOOKED: 'analytics.slice.pmtOutcomeUnbooked',
    },
    pmt_case_results: {
      OPEN: 'analytics.slice.pmtCaseOpen',
      REFUNDED: 'analytics.slice.pmtCaseRefunded',
      NOT_REFUNDABLE: 'analytics.slice.pmtCaseNotRefundable',
      REJECTED: 'analytics.slice.pmtCaseRejected',
      BOOKED: 'analytics.slice.pmtCaseBooked',
    },
    pmt_refund_status: {
      QUEUED: 'analytics.slice.pmtRefundQueued',
      SENDING: 'analytics.slice.pmtRefundSending',
      PROCESSING: 'analytics.slice.pmtRefundProcessing',
      SUCCEEDED: 'analytics.slice.pmtRefundSucceeded',
      FAILED: 'analytics.slice.pmtRefundFailed',
      RECONCILIATION_REQUIRED: 'analytics.slice.pmtRefundReconcile',
    },
    pmt_refund_sources: {
      POD_CANCELLATION: 'analytics.slice.pmtSourcePodCancellation',
      FINANCE_REFUND: 'analytics.slice.pmtSourceFinanceRefund',
      BACKOUT: 'analytics.slice.pmtSourceBackout',
      RENTAL: 'analytics.slice.pmtSourceRental',
    },
    pmt_backout_status: {
      IN_PROCESS: 'analytics.slice.pmtBackoutInProcess',
      CANCELLED: 'analytics.slice.pmtBackoutCancelled',
      SPOT_FILLED: 'analytics.slice.pmtBackoutSpotFilled',
    },
  },
  leaderboards: {
    pmt_top_pods: {
      title: 'analytics.leaderboard.pmtTopPods',
      hint: 'analytics.leaderboard.pmtTopPodsHint',
      name: 'analytics.leaderboard.pmtPod',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    pmt_col_cases: 'analytics.leaderboard.pmtColCases',
    pmt_col_open: 'analytics.leaderboard.pmtColOpen',
    pmt_col_attempts: 'analytics.leaderboard.pmtColAttempts',
    pmt_col_amount: 'analytics.leaderboard.pmtColAmount',
  },
};
