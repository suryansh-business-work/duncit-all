import type { PageCopy } from './types';

/** CRM Outreach: calls, emails, WhatsApp, notes and reminders. Team members are named by the data. */
export const CRM_OUTREACH_COPY: PageCopy = {
  kpis: {
    out_calls: { title: 'analytics.kpi.outCalls', hint: 'analytics.kpi.outCallsHint' },
    out_connect_rate: { title: 'analytics.kpi.outConnectRate', hint: 'analytics.kpi.outConnectRateHint' },
    out_call_length: { title: 'analytics.kpi.outCallLength', hint: 'analytics.kpi.outCallLengthHint' },
    out_emails: { title: 'analytics.kpi.outEmails', hint: 'analytics.kpi.outEmailsHint' },
    out_emails_failed: { title: 'analytics.kpi.outEmailsFailed', hint: 'analytics.kpi.outEmailsFailedHint' },
    out_wa_sent: { title: 'analytics.kpi.outWaSent', hint: 'analytics.kpi.outWaSentHint' },
    out_wa_received: { title: 'analytics.kpi.outWaReceived', hint: 'analytics.kpi.outWaReceivedHint' },
    out_bulk_sent: { title: 'analytics.kpi.outBulkSent', hint: 'analytics.kpi.outBulkSentHint' },
    out_bulk_reply_rate: { title: 'analytics.kpi.outBulkReplyRate', hint: 'analytics.kpi.outBulkReplyRateHint' },
    out_opt_outs: { title: 'analytics.kpi.outOptOuts', hint: 'analytics.kpi.outOptOutsHint' },
    out_reminders_kept: { title: 'analytics.kpi.outRemindersKept', hint: 'analytics.kpi.outRemindersKeptHint' },
    out_reminders_overdue: {
      title: 'analytics.kpi.outRemindersOverdue',
      hint: 'analytics.kpi.outRemindersOverdueHint',
    },
  },
  trends: {
    out_contacts: { title: 'analytics.trend.outContacts', hint: 'analytics.trend.outContactsHint' },
    out_whatsapp: { title: 'analytics.trend.outWhatsapp', hint: 'analytics.trend.outWhatsappHint' },
    out_follow_ups: { title: 'analytics.trend.outFollowUps', hint: 'analytics.trend.outFollowUpsHint' },
  },
  series: {
    out_notes: 'analytics.series.outNotes',
    out_reminders_due: 'analytics.series.outRemindersDue',
    out_reminders_done: 'analytics.series.outRemindersDone',
  },
  breakdowns: {
    out_call_outcome: 'analytics.breakdown.outCallOutcome',
    out_call_mode: 'analytics.breakdown.outCallMode',
    out_call_direction: 'analytics.breakdown.outCallDirection',
    out_call_sentiment: 'analytics.breakdown.outCallSentiment',
    out_by_lead_type: 'analytics.breakdown.outByLeadType',
    out_bulk_outcome: 'analytics.breakdown.outBulkOutcome',
  },
  slices: {
    out_call_outcome: {
      COMPLETED: 'analytics.slice.outCompleted',
      NO_ANSWER: 'analytics.slice.outNoAnswer',
      BUSY: 'analytics.slice.outBusy',
      FAILED: 'analytics.slice.outCallFailed',
      UNFINISHED: 'analytics.slice.outUnfinished',
    },
    out_call_mode: {
      PORTAL: 'analytics.slice.outModePortal',
      AI: 'analytics.slice.outModeAi',
      DEVICE: 'analytics.slice.outModeDevice',
      OTHER: 'analytics.slice.outModeOther',
    },
    out_call_direction: {
      OUTBOUND: 'analytics.slice.outOutbound',
      INBOUND: 'analytics.slice.outInbound',
    },
    out_call_sentiment: {
      POSITIVE: 'analytics.slice.outPositive',
      NEUTRAL: 'analytics.slice.outNeutral',
      NEGATIVE: 'analytics.slice.outNegative',
      MIXED: 'analytics.slice.outMixed',
    },
    out_by_lead_type: {
      VENUE_LEAD: 'analytics.slice.outVenue',
      HOST_LEAD: 'analytics.slice.outHost',
      ECOMM_LEAD: 'analytics.slice.outEcomm',
      CREATOR_LEAD: 'analytics.slice.outCreator',
      COMMUNITY_LEAD: 'analytics.slice.outCommunity',
    },
    out_bulk_outcome: {
      SENT: 'analytics.slice.outBulkSent',
      FAILED: 'analytics.slice.outBulkFailed',
      SKIPPED: 'analytics.slice.outBulkSkipped',
      PENDING: 'analytics.slice.outBulkPending',
    },
  },
  leaderboards: {
    out_staff: {
      title: 'analytics.leaderboard.outStaff',
      hint: 'analytics.leaderboard.outStaffHint',
      name: 'analytics.leaderboard.outStaffMember',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    out_staff_calls: 'analytics.leaderboard.outStaffCalls',
    out_staff_talk: 'analytics.leaderboard.outStaffTalk',
    out_staff_emails: 'analytics.leaderboard.outStaffEmails',
    out_staff_whatsapp: 'analytics.leaderboard.outStaffWhatsapp',
    out_staff_notes: 'analytics.leaderboard.outStaffNotes',
  },
};
