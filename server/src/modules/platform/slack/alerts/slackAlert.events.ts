/**
 * Every event a console can announce on Slack, and which console owns it.
 *
 * Support's six are the six queues its sidebar lists. Finance's are the moments
 * the team must act on or would want to hear about at once — money waiting for
 * approval, and money that did not move when it should have — each researched
 * to the server code that records it and the Finance page where it is handled.
 *
 * Titles and the button label are copy (`email.slackAlert.*`), never typed here;
 * `samplePath` is where a test post's button lands.
 */
export type SlackAlertPortal = 'SUPPORT' | 'FINANCE' | 'ONBOARDING' | 'VENUES';
export const SLACK_ALERT_PORTALS: readonly SlackAlertPortal[] = ['SUPPORT', 'FINANCE', 'ONBOARDING', 'VENUES'];

interface SlackAlertEventDef {
  portal: SlackAlertPortal;
  /** Slack emoji shortcode leading the header. */
  emoji: string;
  samplePath: string;
}

const support = (emoji: string, samplePath: string): SlackAlertEventDef => ({ portal: 'SUPPORT', emoji, samplePath });
const finance = (emoji: string, samplePath: string): SlackAlertEventDef => ({ portal: 'FINANCE', emoji, samplePath });
const onboarding = (emoji: string, samplePath: string): SlackAlertEventDef => ({ portal: 'ONBOARDING', emoji, samplePath });
const venues = (emoji: string, samplePath: string): SlackAlertEventDef => ({ portal: 'VENUES', emoji, samplePath });

export const SLACK_ALERT_EVENTS = {
  SUPPORT_SOS: support(':rotating_light:', '/sos'),
  SUPPORT_CALLBACK: support(':telephone_receiver:', '/callbacks'),
  SUPPORT_TICKET: support(':ticket:', '/tickets'),
  SUPPORT_CHAT: support(':speech_balloon:', '/live-chat'),
  SUPPORT_FAQ_SUBMISSION: support(':grey_question:', '/faqs/submissions'),
  SUPPORT_REPORTED_PROBLEM: support(':warning:', '/reported-problems'),

  FINANCE_WITHDRAWAL_REQUESTED: finance(':outbox_tray:', '/withdrawals'),
  FINANCE_WITHDRAWAL_FAILED: finance(':x:', '/withdrawals/logs'),
  FINANCE_SEND_MONEY_FAILED: finance(':x:', '/send-money/logs'),
  FINANCE_PAYOUT_REVERSED: finance(':leftwards_arrow_with_hook:', '/withdrawals/logs'),
  FINANCE_PAYMENT_RELEASE_SUBMITTED: finance(':moneybag:', '/payment-release'),
  FINANCE_PAYROLL_APPROVED: finance(':spiral_calendar_pad:', '/payroll'),
  FINANCE_PAYROLL_PAYOUT_FAILED: finance(':x:', '/payroll'),
  FINANCE_REFUND_STUCK: finance(':hourglass:', '/payment-logs'),
  FINANCE_REFUND_REFUSED: finance(':no_entry:', '/payment-logs'),
  FINANCE_PAYMENT_CLAIM: finance(':receipt:', '/failed-payments'),
  FINANCE_BOOKING_FAILED: finance(':credit_card:', '/failed-payments'),
  FINANCE_BACKOUT_REFUND_DUE: finance(':repeat:', '/backout-refunds'),
  FINANCE_EXPENSE_CLAIM: finance(':page_facing_up:', '/employee-expenses'),

  // Onboarding's two survey channels: a duncit.com survey answered, and an
  // onboarding survey answered in the apps or from a CRM lead.
  ONBOARDING_EXTERNAL_SURVEY_RESPONSE: onboarding(':clipboard:', '/surveys/logs/external'),
  ONBOARDING_INTERNAL_SURVEY_RESPONSE: onboarding(':memo:', '/surveys/logs/internal'),

  // Venues: a venue asks to buy a plan from duncit.com/solutions/plans (Contact for purchase).
  VENUES_PLAN_REQUEST: venues(':shopping_trolley:', '/plan-requests'),
} as const satisfies Record<string, SlackAlertEventDef>;

export type SlackAlertEventKey = keyof typeof SLACK_ALERT_EVENTS;

export const SLACK_ALERT_EVENT_KEYS = Object.keys(SLACK_ALERT_EVENTS) as SlackAlertEventKey[];

export const isSlackAlertEvent = (value: string): value is SlackAlertEventKey =>
  Object.prototype.hasOwnProperty.call(SLACK_ALERT_EVENTS, value);

/** One console's events, in the order its settings page lists them. */
export const eventsOf = (portal: SlackAlertPortal): SlackAlertEventKey[] =>
  SLACK_ALERT_EVENT_KEYS.filter((key) => SLACK_ALERT_EVENTS[key].portal === portal);
