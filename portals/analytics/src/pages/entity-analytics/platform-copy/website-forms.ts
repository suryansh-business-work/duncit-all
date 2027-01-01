import type { PageCopy } from './types';

/**
 * Website Forms: newsletter sign-ups, contact messages and job applications.
 * Roles are named by the data; sources and statuses are named here.
 */
export const WEBSITE_FORMS_COPY: PageCopy = {
  kpis: {
    web_forms: { title: 'analytics.kpi.webForms', hint: 'analytics.kpi.webFormsHint' },
    web_signups: { title: 'analytics.kpi.webSignups', hint: 'analytics.kpi.webSignupsHint' },
    web_unsubscribes: { title: 'analytics.kpi.webUnsubscribes', hint: 'analytics.kpi.webUnsubscribesHint' },
    web_subscribers: { title: 'analytics.kpi.webSubscribers', hint: 'analytics.kpi.webSubscribersHint' },
    web_messages: { title: 'analytics.kpi.webMessages', hint: 'analytics.kpi.webMessagesHint' },
    web_messages_open: { title: 'analytics.kpi.webMessagesOpen', hint: 'analytics.kpi.webMessagesOpenHint' },
    web_closed_rate: { title: 'analytics.kpi.webClosedRate', hint: 'analytics.kpi.webClosedRateHint' },
    web_ticket_rate: { title: 'analytics.kpi.webTicketRate', hint: 'analytics.kpi.webTicketRateHint' },
    web_applications: { title: 'analytics.kpi.webApplications', hint: 'analytics.kpi.webApplicationsHint' },
    web_applications_new: { title: 'analytics.kpi.webApplicationsNew', hint: 'analytics.kpi.webApplicationsNewHint' },
  },
  trends: {
    web_received: { title: 'analytics.trend.webReceived', hint: 'analytics.trend.webReceivedHint' },
    web_list: { title: 'analytics.trend.webList', hint: 'analytics.trend.webListHint' },
  },
  series: {},
  breakdowns: {
    web_by_form: 'analytics.breakdown.webByForm',
    web_signups_by_source: 'analytics.breakdown.webSignupsBySource',
    web_messages_by_status: 'analytics.breakdown.webMessagesByStatus',
    web_messages_by_ticket: 'analytics.breakdown.webMessagesByTicket',
    web_applications_by_status: 'analytics.breakdown.webApplicationsByStatus',
  },
  slices: {
    web_by_form: {
      SIGNUP: 'analytics.slice.webSignup',
      MESSAGE: 'analytics.slice.webMessage',
      APPLICATION: 'analytics.slice.webApplication',
    },
    web_signups_by_source: {
      WEBSITE_FOOTER: 'analytics.slice.webFooter',
      WEBSITE_PAGE: 'analytics.slice.webPage',
      ECOMM_STORE: 'analytics.slice.webStore',
      MWEB: 'analytics.slice.webMweb',
      ADMIN: 'analytics.slice.webAdmin',
      OTHER: 'analytics.slice.webOther',
    },
    web_messages_by_status: {
      NEW: 'analytics.slice.webNew',
      IN_PROGRESS: 'analytics.slice.webInProgress',
      RESOLVED: 'analytics.slice.webResolved',
      ARCHIVED: 'analytics.slice.webArchived',
    },
    web_messages_by_ticket: {
      TICKET: 'analytics.slice.webTicket',
      NO_TICKET: 'analytics.slice.webNoTicket',
    },
    web_applications_by_status: {
      NEW: 'analytics.slice.webApplicationNew',
      SHORTLISTED: 'analytics.slice.webShortlisted',
      REJECTED: 'analytics.slice.webRejected',
      HIRED: 'analytics.slice.webHired',
    },
  },
  leaderboards: {
    web_top_roles: {
      title: 'analytics.leaderboard.webTopRoles',
      hint: 'analytics.leaderboard.webTopRolesHint',
      name: 'analytics.leaderboard.webRole',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    web_applications: 'analytics.leaderboard.webApplications',
    web_shortlisted: 'analytics.leaderboard.webShortlisted',
    web_hired: 'analytics.leaderboard.webHired',
    web_rejected: 'analytics.leaderboard.webRejected',
  },
};
