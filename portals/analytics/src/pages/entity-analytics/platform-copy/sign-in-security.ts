import type { PageCopy } from './types';

/**
 * Security > Sign-in Security. Consoles are named by the data; methods, places,
 * results and channels are named here.
 */
export const SIGN_IN_SECURITY_COPY: PageCopy = {
  kpis: {
    sec_logins: { title: 'analytics.kpi.secLogins', hint: 'analytics.kpi.secLoginsHint' },
    sec_accounts: { title: 'analytics.kpi.secAccounts', hint: 'analytics.kpi.secAccountsHint' },
    sec_portal_logins: { title: 'analytics.kpi.secPortalLogins', hint: 'analytics.kpi.secPortalLoginsHint' },
    sec_two_factor: { title: 'analytics.kpi.secTwoFactor', hint: 'analytics.kpi.secTwoFactorHint' },
    sec_locked: { title: 'analytics.kpi.secLocked', hint: 'analytics.kpi.secLockedHint' },
    sec_checks: { title: 'analytics.kpi.secChecks', hint: 'analytics.kpi.secChecksHint' },
    sec_check_rate: { title: 'analytics.kpi.secCheckRate', hint: 'analytics.kpi.secCheckRateHint' },
    sec_requests: { title: 'analytics.kpi.secRequests', hint: 'analytics.kpi.secRequestsHint' },
    sec_requests_waiting: { title: 'analytics.kpi.secRequestsWaiting', hint: 'analytics.kpi.secRequestsWaitingHint' },
    sec_request_wait: { title: 'analytics.kpi.secRequestWait', hint: 'analytics.kpi.secRequestWaitHint' },
    sec_codes_sent: { title: 'analytics.kpi.secCodesSent', hint: 'analytics.kpi.secCodesSentHint' },
    sec_code_rate: { title: 'analytics.kpi.secCodeRate', hint: 'analytics.kpi.secCodeRateHint' },
  },
  trends: {
    sec_signins: { title: 'analytics.trend.secSignins', hint: 'analytics.trend.secSigninsHint' },
    sec_check_results: { title: 'analytics.trend.secCheckResults', hint: 'analytics.trend.secCheckResultsHint' },
    sec_request_flow: { title: 'analytics.trend.secRequestFlow', hint: 'analytics.trend.secRequestFlowHint' },
  },
  series: {
    sec_verified: 'analytics.series.secVerified',
    sec_exceptions: 'analytics.series.secExceptions',
    sec_denied: 'analytics.series.secDenied',
    sec_requests_decided: 'analytics.series.secRequestsDecided',
  },
  breakdowns: {
    sec_by_method: 'analytics.breakdown.secByMethod',
    sec_by_surface: 'analytics.breakdown.secBySurface',
    sec_check_result: 'analytics.breakdown.secCheckResult',
    sec_request_status: 'analytics.breakdown.secRequestStatus',
    sec_location_error: 'analytics.breakdown.secLocationError',
    sec_codes_by_channel: 'analytics.breakdown.secCodesByChannel',
  },
  slices: {
    sec_by_method: {
      EMAIL: 'analytics.slice.secEmail',
      GOOGLE: 'analytics.slice.secGoogle',
      APPLE: 'analytics.slice.secApple',
      OTP: 'analytics.slice.secOtp',
      TRUECALLER: 'analytics.slice.secTruecaller',
    },
    sec_by_surface: {
      NATIVE: 'analytics.slice.secNative',
      MWEB: 'analytics.slice.secMweb',
      PORTAL: 'analytics.slice.secPortal',
      WEBSITE: 'analytics.slice.secWebsite',
      OTHER: 'analytics.slice.secOther',
    },
    sec_check_result: {
      VERIFIED: 'analytics.slice.secVerified',
      EXCEPTION_APPROVED: 'analytics.slice.secExceptionApproved',
      LOCATION_DENIED: 'analytics.slice.secLocationDenied',
    },
    sec_request_status: {
      PENDING: 'analytics.slice.secPending',
      APPROVED: 'analytics.slice.secApproved',
      REJECTED: 'analytics.slice.secRejected',
      USED: 'analytics.slice.secUsed',
      EXPIRED: 'analytics.slice.secExpired',
    },
    sec_location_error: {
      PERMISSION_DENIED: 'analytics.slice.secPermissionDenied',
      POSITION_UNAVAILABLE: 'analytics.slice.secPositionUnavailable',
      TIMEOUT: 'analytics.slice.secTimeout',
      UNSUPPORTED: 'analytics.slice.secUnsupported',
    },
    sec_codes_by_channel: {
      SMS: 'analytics.slice.secSms',
      WHATSAPP: 'analytics.slice.secWhatsapp',
      EMAIL: 'analytics.slice.secCodeEmail',
    },
  },
  leaderboards: {
    sec_consoles: {
      title: 'analytics.leaderboard.secConsoles',
      hint: 'analytics.leaderboard.secConsolesHint',
      name: 'analytics.leaderboard.secConsole',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    sec_checks: 'analytics.leaderboard.secChecks',
    sec_verified: 'analytics.leaderboard.secVerified',
    sec_exceptions: 'analytics.leaderboard.secExceptions',
    sec_denied: 'analytics.leaderboard.secDenied',
    sec_check_rate: 'analytics.leaderboard.secCheckRate',
  },
};
