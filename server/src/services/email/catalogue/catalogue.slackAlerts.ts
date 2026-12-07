/**
 * The words of a Support / Finance Slack alert (slackAlert.message.ts).
 *
 * Kept with the email copy because the post is built by the same `reportCopy`
 * translator the release notices use, so Admin > Localization translates both
 * from one place and the seeder ships these with every other `email.*` key.
 */
export const SLACK_ALERT_FALLBACK: Record<string, string> = {
  'email.slackAlert.open': 'Open in {portal}',
  'email.slackAlert.portal.SUPPORT': 'Support Portal',
  'email.slackAlert.portal.FINANCE': 'Finance Portal',
  'email.slackAlert.testReference': 'TEST',
  'email.slackAlert.testSummary':
    'This is a test post from Duncit. Real alerts for this event will land in this channel with the full details and a link.',

  'email.slackAlert.event.SUPPORT_SOS': 'SOS alert raised',
  'email.slackAlert.event.SUPPORT_CALLBACK': 'Callback requested',
  'email.slackAlert.event.SUPPORT_TICKET': 'New support ticket',
  'email.slackAlert.event.SUPPORT_CHAT': 'New chat with us',
  'email.slackAlert.event.SUPPORT_FAQ_SUBMISSION': 'New FAQ question submitted',
  'email.slackAlert.event.SUPPORT_REPORTED_PROBLEM': 'Problem reported',
  'email.slackAlert.event.FINANCE_WITHDRAWAL_REQUESTED': 'Withdrawal requested',
  'email.slackAlert.event.FINANCE_WITHDRAWAL_FAILED': 'Withdrawal payout failed',
  'email.slackAlert.event.FINANCE_SEND_MONEY_FAILED': 'Send Money transfer failed',
  'email.slackAlert.event.FINANCE_PAYOUT_REVERSED': 'Paid payout reversed by the bank',
  'email.slackAlert.event.FINANCE_PAYMENT_RELEASE_SUBMITTED': 'Payment release waiting for approval',
  'email.slackAlert.event.FINANCE_PAYROLL_APPROVED': 'Payroll approved, waiting for release',
  'email.slackAlert.event.FINANCE_PAYROLL_PAYOUT_FAILED': 'Salary payout failed',
  'email.slackAlert.event.FINANCE_REFUND_STUCK': 'Refund needs reconciliation',
  'email.slackAlert.event.FINANCE_REFUND_REFUSED': 'Refund refused by the gateway',
  'email.slackAlert.event.FINANCE_PAYMENT_CLAIM': 'Payment deduction claim filed',
  'email.slackAlert.event.FINANCE_BOOKING_FAILED': 'Payment captured but booking failed',
  'email.slackAlert.event.FINANCE_BACKOUT_REFUND_DUE': 'Backout refund due',
  'email.slackAlert.event.FINANCE_EXPENSE_CLAIM': 'Expense claim submitted',

  'email.slackAlert.field.user': 'Member',
  'email.slackAlert.field.phone': 'Phone',
  'email.slackAlert.field.email': 'Email',
  'email.slackAlert.field.pod': 'Pod',
  'email.slackAlert.field.venue': 'Venue',
  'email.slackAlert.field.club': 'Club',
  'email.slackAlert.field.host': 'Host',
  'email.slackAlert.field.startsAt': 'Starts',
  'email.slackAlert.field.location': 'Location',
  'email.slackAlert.field.category': 'Category',
  'email.slackAlert.field.priority': 'Priority',
  'email.slackAlert.field.source': 'Source',
  'email.slackAlert.field.platform': 'Platform',
  'email.slackAlert.field.amount': 'Amount',
  'email.slackAlert.field.beneficiary': 'Paid to',
  'email.slackAlert.field.role': 'Role',
  'email.slackAlert.field.method': 'Method',
  'email.slackAlert.field.reason': 'Reason',
  'email.slackAlert.field.error': 'Why it failed',
  'email.slackAlert.field.attempt': 'Attempt',
  'email.slackAlert.field.kind': 'Type',
  'email.slackAlert.field.month': 'Month',
  'email.slackAlert.field.employees': 'Employees',
  'email.slackAlert.field.approvedBy': 'Approved by',
  'email.slackAlert.field.initiatedBy': 'Sent by',
  'email.slackAlert.field.paymentId': 'Payment',
  'email.slackAlert.field.ticket': 'Ticket',
  'email.slackAlert.field.employee': 'Employee',
};
