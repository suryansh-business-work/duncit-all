import type { NestedCatalogue } from '../catalogue';

/**
 * Slack alerts — a namespace of its own, not a surface's.
 *
 * The same card renders in the Support portal and the Finance portal, and the
 * Communications portal lists what it posted, so this copy belongs to no single
 * portal bundle. @duncit/slack/mui layers it under whatever the portal's own
 * provider serves, so an admin translation still wins.
 */
export const SLACK_ALERTS_BUNDLE: NestedCatalogue = {
  slackAlerts: {
    title: 'Slack alerts',
    subtitle:
      'Pick a Slack channel for each event. Every new one is posted there with its details and a button that opens it in this portal. Choose Off to stop posting it. Records are always saved here first, so nothing is lost either way.',
    pageSubtitle: 'Where this portal posts on Slack, one channel per event.',
    channel: 'Slack channel',
    off: 'Off (not posted)',
    private: 'Private',
    missing: 'The bot can no longer see this channel',
    notMember:
      'The Duncit bot is not in this channel yet, so posts to it will fail. Add the bot to the channel in Slack, or join a public channel from the Communications portal, Slack page.',
    notConfigured:
      'Slack is not connected yet. Add the bot token in the Tech portal under Environment, Slack, then come back here.',
    unreachable: 'Slack could not be reached: {error}',
    invalidChannel: 'Pick a channel from the list.',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Slack alerts saved.',
    test: 'Send test',
    testing: 'Sending…',
    testSent: 'A test alert was posted to #{channel}.',
    testNeedsSave: 'Save this channel first, then send a test.',
    readOnly: 'You can see these settings. Only a manager can change them.',
    event: {
      SUPPORT_SOS: { label: 'SOS Alerts', hint: 'A member raises an SOS during a pod.' },
      SUPPORT_CALLBACK: { label: 'Callback Requests', hint: 'A member asks Support to call them back.' },
      SUPPORT_TICKET: {
        label: 'Tickets',
        hint: 'A support ticket is opened, from the app, the contact form, the store or email.',
      },
      SUPPORT_CHAT: { label: 'Chat with Us', hint: 'A member starts a new Chat with Us conversation.' },
      SUPPORT_FAQ_SUBMISSION: {
        label: 'FAQ Submissions',
        hint: 'A website visitor asks a question the FAQs do not answer.',
      },
      SUPPORT_REPORTED_PROBLEM: {
        label: 'Reported Problems',
        hint: 'Someone sends Report a Problem from the app.',
      },
      FINANCE_WITHDRAWAL_REQUESTED: {
        label: 'Withdrawal requested',
        hint: 'A host, venue or club admin asks to withdraw their earnings.',
      },
      FINANCE_WITHDRAWAL_FAILED: {
        label: 'Withdrawal failed',
        hint: 'A withdrawal payout fails at the bank or payout provider.',
      },
      FINANCE_SEND_MONEY_FAILED: { label: 'Send Money failed', hint: 'A Send Money transfer fails.' },
      FINANCE_PAYOUT_REVERSED: {
        label: 'Payout reversed',
        hint: 'A payout that was marked paid comes back reversed by the bank.',
      },
      FINANCE_PAYMENT_RELEASE_SUBMITTED: {
        label: 'Payment release requested',
        hint: 'A completed pod asks Finance to release its payouts.',
      },
      FINANCE_PAYROLL_APPROVED: { label: 'Payroll approved', hint: 'A payroll run is approved for payout.' },
      FINANCE_PAYROLL_PAYOUT_FAILED: {
        label: 'Payroll payout failed',
        hint: 'An employee salary payout fails.',
      },
      FINANCE_REFUND_STUCK: {
        label: 'Refund needs reconciling',
        hint: 'A gateway refund could not be confirmed and needs a person to check it.',
      },
      FINANCE_REFUND_REFUSED: {
        label: 'Refund refused',
        hint: 'The payment gateway refuses a refund.',
      },
      FINANCE_PAYMENT_CLAIM: {
        label: 'Payment claim',
        hint: 'A member says they paid but did not get their booking.',
      },
      FINANCE_BOOKING_FAILED: {
        label: 'Booking failed after payment',
        hint: 'A payment succeeded but the booking could not be completed.',
      },
      FINANCE_BACKOUT_REFUND_DUE: {
        label: 'Backout refund due',
        hint: 'A backed-out spot was filled, so the member is owed a refund.',
      },
      FINANCE_EXPENSE_CLAIM: {
        label: 'Expense claim',
        hint: 'An employee submits an expense claim.',
      },
      ONBOARDING_EXTERNAL_SURVEY_RESPONSE: {
        label: 'External survey answered',
        hint: 'Somebody finishes a survey on duncit.com.',
      },
      ONBOARDING_INTERNAL_SURVEY_RESPONSE: {
        label: 'Internal survey answered',
        hint: 'An onboarding survey is answered in the app, by staff on a CRM lead, or from a CRM survey link.',
      },
      VENUES_PLAN_REQUEST: {
        label: 'Plan purchase request',
        hint: 'A venue asks to buy a plan with Contact for purchase on duncit.com.',
      },
    },
    portal: { SUPPORT: 'Support', FINANCE: 'Finance', ONBOARDING: 'Onboarding', VENUES: 'Venues' },
    status: { SENT: 'Sent', FAILED: 'Failed' },
    logs: {
      title: 'Slack logs',
      subtitle:
        'Every Slack alert Support, Finance and Onboarding posted, or tried to post and could not, with a link to the record and to the Slack message.',
      search: 'Search reference, title, channel or error',
      empty: 'No Slack alerts yet.',
      when: 'When',
      portal: 'Portal',
      event: 'Event',
      status: 'Status',
      channel: 'Channel',
      reference: 'Reference',
      details: 'Details',
      error: 'Error',
      links: 'Open',
      openRecord: 'Open record',
      openSlack: 'Open in Slack',
      total: 'Total',
      sent: 'Sent',
      failed: 'Failed',
      support: 'Support',
      finance: 'Finance',
      onboarding: 'Onboarding',
      venues: 'Venues',
    },
  },
};
