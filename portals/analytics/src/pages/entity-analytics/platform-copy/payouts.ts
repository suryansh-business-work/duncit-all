import type { PageCopy } from './types';

/** Money > Payouts. Pods are named by the data; statuses, partners and reasons are named here. */
export const PAYOUTS_COPY: PageCopy = {
  kpis: {
    pay_requested: { title: 'analytics.kpi.payRequested', hint: 'analytics.kpi.payRequestedHint' },
    pay_requested_amount: { title: 'analytics.kpi.payRequestedAmount', hint: 'analytics.kpi.payRequestedAmountHint' },
    pay_paid: { title: 'analytics.kpi.payPaid', hint: 'analytics.kpi.payPaidHint' },
    pay_paid_amount: { title: 'analytics.kpi.payPaidAmount', hint: 'analytics.kpi.payPaidAmountHint' },
    pay_days_to_pay: { title: 'analytics.kpi.payDaysToPay', hint: 'analytics.kpi.payDaysToPayHint' },
    pay_waiting: { title: 'analytics.kpi.payWaiting', hint: 'analytics.kpi.payWaitingHint' },
    pay_due: { title: 'analytics.kpi.payDue', hint: 'analytics.kpi.payDueHint' },
    pay_failures: { title: 'analytics.kpi.payFailures', hint: 'analytics.kpi.payFailuresHint' },
    pay_success_rate: { title: 'analytics.kpi.paySuccessRate', hint: 'analytics.kpi.paySuccessRateHint' },
    pay_sent_amount: { title: 'analytics.kpi.paySentAmount', hint: 'analytics.kpi.paySentAmountHint' },
    pay_release_days: { title: 'analytics.kpi.payReleaseDays', hint: 'analytics.kpi.payReleaseDaysHint' },
    pay_releases_waiting: { title: 'analytics.kpi.payReleasesWaiting', hint: 'analytics.kpi.payReleasesWaitingHint' },
  },
  trends: {
    pay_withdrawals: { title: 'analytics.trend.payWithdrawals', hint: 'analytics.trend.payWithdrawalsHint' },
    pay_money_out: { title: 'analytics.trend.payMoneyOut', hint: 'analytics.trend.payMoneyOutHint' },
    pay_releases: { title: 'analytics.trend.payReleases', hint: 'analytics.trend.payReleasesHint' },
  },
  series: {
    pay_rejected: 'analytics.series.payRejected',
    pay_releases_raised: 'analytics.series.payReleasesRaised',
    pay_releases_approved: 'analytics.series.payReleasesApproved',
    pay_releases_rejected: 'analytics.series.payReleasesRejected',
  },
  breakdowns: {
    pay_by_decision: 'analytics.breakdown.payByDecision',
    pay_by_payment: 'analytics.breakdown.payByPayment',
    pay_by_role: 'analytics.breakdown.payByRole',
    pay_release_status: 'analytics.breakdown.payReleaseStatus',
    pay_release_kinds: 'analytics.breakdown.payReleaseKinds',
    pay_send_categories: 'analytics.breakdown.paySendCategories',
  },
  slices: {
    pay_by_decision: {
      PENDING: 'analytics.slice.payDecisionPending',
      APPROVED: 'analytics.slice.payDecisionApproved',
      PARTIALLY_APPROVED: 'analytics.slice.payDecisionPartial',
      REJECTED: 'analytics.slice.payDecisionRejected',
    },
    pay_by_payment: {
      PROCESSING: 'analytics.slice.payPaymentProcessing',
      PAID: 'analytics.slice.payPaymentPaid',
      FAILED: 'analytics.slice.payPaymentFailed',
    },
    pay_by_role: {
      HOST: 'analytics.slice.payRoleHost',
      VENUE_OWNER: 'analytics.slice.payRoleVenueOwner',
      ECOMM_MANAGER: 'analytics.slice.payRoleEcommManager',
      CLUB_ADMIN: 'analytics.slice.payRoleClubAdmin',
    },
    pay_release_status: {
      PENDING: 'analytics.slice.payReleasePending',
      APPROVED: 'analytics.slice.payReleaseApproved',
      REJECTED: 'analytics.slice.payReleaseRejected',
    },
    pay_release_kinds: {
      HOST_PAYMENT: 'analytics.slice.payKindHostPayment',
      VENUE_BILLING: 'analytics.slice.payKindVenueBilling',
      CLUB_ADMIN: 'analytics.slice.payKindClubAdmin',
      ECOMM_PAYMENT: 'analytics.slice.payKindEcommPayment',
      VENUE_RENTAL: 'analytics.slice.payKindVenueRental',
    },
    pay_send_categories: {
      REFUND: 'analytics.slice.paySendRefund',
      REIMBURSEMENT: 'analytics.slice.paySendReimbursement',
      ADJUSTMENT: 'analytics.slice.paySendAdjustment',
      OTHER: 'analytics.slice.paySendOther',
    },
  },
  leaderboards: {
    pay_top_pods: {
      title: 'analytics.leaderboard.payTopPods',
      hint: 'analytics.leaderboard.payTopPodsHint',
      name: 'analytics.leaderboard.payPod',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    pay_col_released: 'analytics.leaderboard.payColReleased',
    pay_col_payouts: 'analytics.leaderboard.payColPayouts',
    pay_col_requested: 'analytics.leaderboard.payColRequested',
    pay_col_cut: 'analytics.leaderboard.payColCut',
  },
};
