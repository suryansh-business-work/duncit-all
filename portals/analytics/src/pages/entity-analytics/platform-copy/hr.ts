import type { PageCopy } from './types';

/**
 * Company > HR: the team, its leave and its bank changes, as counts and days.
 * Departments and leave types are named by the data.
 */
export const HR_COPY: PageCopy = {
  kpis: {
    hr_headcount: { title: 'analytics.kpi.hrHeadcount', hint: 'analytics.kpi.hrHeadcountHint' },
    hr_on_notice: { title: 'analytics.kpi.hrOnNotice', hint: 'analytics.kpi.hrOnNoticeHint' },
    hr_joiners: { title: 'analytics.kpi.hrJoiners', hint: 'analytics.kpi.hrJoinersHint' },
    hr_leavers: { title: 'analytics.kpi.hrLeavers', hint: 'analytics.kpi.hrLeaversHint' },
    hr_leave_requests: { title: 'analytics.kpi.hrLeaveRequests', hint: 'analytics.kpi.hrLeaveRequestsHint' },
    hr_leave_days: { title: 'analytics.kpi.hrLeaveDays', hint: 'analytics.kpi.hrLeaveDaysHint' },
    hr_leave_approval_rate: { title: 'analytics.kpi.hrLeaveApprovalRate', hint: 'analytics.kpi.hrLeaveApprovalRateHint' },
    hr_leave_decision_days: { title: 'analytics.kpi.hrLeaveDecisionDays', hint: 'analytics.kpi.hrLeaveDecisionDaysHint' },
    hr_leave_pending: { title: 'analytics.kpi.hrLeavePending', hint: 'analytics.kpi.hrLeavePendingHint' },
    hr_bank_requests: { title: 'analytics.kpi.hrBankRequests', hint: 'analytics.kpi.hrBankRequestsHint' },
    hr_bank_pending: { title: 'analytics.kpi.hrBankPending', hint: 'analytics.kpi.hrBankPendingHint' },
  },
  trends: {
    hr_movement: { title: 'analytics.trend.hrMovement', hint: 'analytics.trend.hrMovementHint' },
    hr_days_off: { title: 'analytics.trend.hrDaysOff', hint: 'analytics.trend.hrDaysOffHint' },
    hr_requests: { title: 'analytics.trend.hrRequests', hint: 'analytics.trend.hrRequestsHint' },
  },
  series: {},
  breakdowns: {
    hr_by_department: 'analytics.breakdown.hrByDepartment',
    hr_by_employment_type: 'analytics.breakdown.hrByEmploymentType',
    hr_by_tenure: 'analytics.breakdown.hrByTenure',
    hr_leave_by_status: 'analytics.breakdown.hrLeaveByStatus',
    hr_leave_by_type: 'analytics.breakdown.hrLeaveByType',
    hr_bank_by_status: 'analytics.breakdown.hrBankByStatus',
  },
  slices: {
    hr_by_employment_type: {
      FULL_TIME: 'analytics.slice.hrFullTime',
      PART_TIME: 'analytics.slice.hrPartTime',
      CONTRACT: 'analytics.slice.hrContract',
      INTERN: 'analytics.slice.hrIntern',
      CONSULTANT: 'analytics.slice.hrConsultant',
    },
    hr_by_tenure: {
      m0: 'analytics.slice.hrTenureUnder6',
      m6: 'analytics.slice.hrTenure6To12',
      m12: 'analytics.slice.hrTenure1To2',
      m24: 'analytics.slice.hrTenure2To5',
      m60: 'analytics.slice.hrTenureOver5',
    },
    hr_leave_by_status: {
      PENDING: 'analytics.slice.hrLeavePending',
      APPROVED: 'analytics.slice.hrLeaveApproved',
      REJECTED: 'analytics.slice.hrLeaveRejected',
      CANCELLED: 'analytics.slice.hrLeaveCancelled',
    },
    hr_bank_by_status: {
      PENDING: 'analytics.slice.hrBankPending',
      APPROVED: 'analytics.slice.hrBankApproved',
      REJECTED: 'analytics.slice.hrBankRejected',
      CANCELLED: 'analytics.slice.hrBankCancelled',
    },
  },
  leaderboards: {
    hr_top_departments: {
      title: 'analytics.leaderboard.hrTopDepartments',
      hint: 'analytics.leaderboard.hrTopDepartmentsHint',
      name: 'analytics.leaderboard.hrDepartment',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    hr_headcount: 'analytics.leaderboard.hrHeadcount',
    hr_joiners: 'analytics.leaderboard.hrJoiners',
    hr_leavers: 'analytics.leaderboard.hrLeavers',
  },
};
