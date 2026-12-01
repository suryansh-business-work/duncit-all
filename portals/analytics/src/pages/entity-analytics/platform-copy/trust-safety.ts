import type { PageCopy } from './types';

/**
 * Operations > Trust and Safety. Reviewers are named by the data; every status
 * is named here. Content reports are on the Legal page.
 */
export const TRUST_SAFETY_COPY: PageCopy = {
  kpis: {
    tns_deletions_requested: { title: 'analytics.kpi.tnsDeletionsRequested', hint: 'analytics.kpi.tnsDeletionsRequestedHint' },
    tns_deletions_completed: { title: 'analytics.kpi.tnsDeletionsCompleted', hint: 'analytics.kpi.tnsDeletionsCompletedHint' },
    tns_deletions_called_off: { title: 'analytics.kpi.tnsDeletionsCalledOff', hint: 'analytics.kpi.tnsDeletionsCalledOffHint' },
    tns_deletions_waiting: { title: 'analytics.kpi.tnsDeletionsWaiting', hint: 'analytics.kpi.tnsDeletionsWaitingHint' },
    tns_deductions: { title: 'analytics.kpi.tnsDeductions', hint: 'analytics.kpi.tnsDeductionsHint' },
    tns_appeals: { title: 'analytics.kpi.tnsAppeals', hint: 'analytics.kpi.tnsAppealsHint' },
    tns_appeal_accept_rate: { title: 'analytics.kpi.tnsAppealAcceptRate', hint: 'analytics.kpi.tnsAppealAcceptRateHint' },
    tns_appeals_waiting: { title: 'analytics.kpi.tnsAppealsWaiting', hint: 'analytics.kpi.tnsAppealsWaitingHint' },
    tns_blocks: { title: 'analytics.kpi.tnsBlocks', hint: 'analytics.kpi.tnsBlocksHint' },
    tns_verifications: { title: 'analytics.kpi.tnsVerifications', hint: 'analytics.kpi.tnsVerificationsHint' },
    tns_verification_rate: { title: 'analytics.kpi.tnsVerificationRate', hint: 'analytics.kpi.tnsVerificationRateHint' },
    tns_verifications_waiting: { title: 'analytics.kpi.tnsVerificationsWaiting', hint: 'analytics.kpi.tnsVerificationsWaitingHint' },
  },
  trends: {
    tns_deletions: { title: 'analytics.trend.tnsDeletions', hint: 'analytics.trend.tnsDeletionsHint' },
    tns_health: { title: 'analytics.trend.tnsHealth', hint: 'analytics.trend.tnsHealthHint' },
    tns_safety: { title: 'analytics.trend.tnsSafety', hint: 'analytics.trend.tnsSafetyHint' },
  },
  series: {
    tns_appeals_accepted: 'analytics.series.tnsAppealsAccepted',
    tns_unblocks: 'analytics.series.tnsUnblocks',
  },
  breakdowns: {
    tns_deletion_status: 'analytics.breakdown.tnsDeletionStatus',
    tns_deletion_reason: 'analytics.breakdown.tnsDeletionReason',
    tns_deletion_queue: 'analytics.breakdown.tnsDeletionQueue',
    tns_deduction_subject: 'analytics.breakdown.tnsDeductionSubject',
    tns_appeal_status: 'analytics.breakdown.tnsAppealStatus',
    tns_verification_status: 'analytics.breakdown.tnsVerificationStatus',
  },
  slices: {
    tns_deletion_status: {
      PENDING: 'analytics.slice.tnsWaiting',
      COMPLETED: 'analytics.slice.tnsDeleted',
      CANCELLED: 'analytics.slice.tnsCancelled',
      REJECTED: 'analytics.slice.tnsTurnedDown',
    },
    tns_deletion_reason: {
      GIVEN: 'analytics.slice.tnsReasonGiven',
      NOT_GIVEN: 'analytics.slice.tnsNoReason',
    },
    tns_deletion_queue: {
      OVERDUE: 'analytics.slice.tnsOverdue',
      THIS_WEEK: 'analytics.slice.tnsThisWeek',
      LATER: 'analytics.slice.tnsLater',
    },
    tns_deduction_subject: {
      USER: 'analytics.slice.tnsMembers',
      VENUE: 'analytics.slice.tnsVenues',
    },
    tns_appeal_status: {
      PENDING: 'analytics.slice.tnsAppealWaiting',
      ACCEPTED: 'analytics.slice.tnsAppealAccepted',
      DENIED: 'analytics.slice.tnsAppealDenied',
    },
    tns_verification_status: {
      PENDING: 'analytics.slice.tnsCheckWaiting',
      APPROVED: 'analytics.slice.tnsCheckApproved',
      REJECTED: 'analytics.slice.tnsCheckRejected',
    },
  },
  leaderboards: {
    tns_reviewers: {
      title: 'analytics.leaderboard.tnsReviewers',
      hint: 'analytics.leaderboard.tnsReviewersHint',
      name: 'analytics.leaderboard.tnsReviewer',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    tns_decisions: 'analytics.leaderboard.tnsDecisions',
    tns_deletions: 'analytics.leaderboard.tnsDeletions',
    tns_appeals: 'analytics.leaderboard.tnsAppeals',
    tns_verifications: 'analytics.leaderboard.tnsVerifications',
  },
};
