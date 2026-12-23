import type { SlackChannel } from './types';

/**
 * Slack alerts: which Slack channel each Support, Finance, Onboarding or Venues event is posted to.
 *
 * The server keeps its own twin of these keys (server/src/modules/platform/
 * slack/alerts/slackAlert.events.ts) because it imports no @duncit package; the
 * GraphQL enum `SlackAlertEvent` is the contract both sides answer to.
 */
export type SlackAlertPortal = 'SUPPORT' | 'FINANCE' | 'ONBOARDING' | 'VENUES';

/** Support's six, in the order the Support sidebar lists its queues. */
export const SUPPORT_ALERT_EVENTS = [
  'SUPPORT_SOS',
  'SUPPORT_CALLBACK',
  'SUPPORT_TICKET',
  'SUPPORT_CHAT',
  'SUPPORT_FAQ_SUBMISSION',
  'SUPPORT_REPORTED_PROBLEM',
] as const;

/** Finance's: money waiting on a decision, and money that did not move. */
export const FINANCE_ALERT_EVENTS = [
  'FINANCE_WITHDRAWAL_REQUESTED',
  'FINANCE_WITHDRAWAL_FAILED',
  'FINANCE_SEND_MONEY_FAILED',
  'FINANCE_PAYOUT_REVERSED',
  'FINANCE_PAYMENT_RELEASE_SUBMITTED',
  'FINANCE_PAYROLL_APPROVED',
  'FINANCE_PAYROLL_PAYOUT_FAILED',
  'FINANCE_REFUND_STUCK',
  'FINANCE_REFUND_REFUSED',
  'FINANCE_PAYMENT_CLAIM',
  'FINANCE_BOOKING_FAILED',
  'FINANCE_BACKOUT_REFUND_DUE',
  'FINANCE_EXPENSE_CLAIM',
] as const;

/** Onboarding's two survey channels: external (duncit.com) and internal (apps, CRM leads). */
export const ONBOARDING_ALERT_EVENTS = [
  'ONBOARDING_EXTERNAL_SURVEY_RESPONSE',
  'ONBOARDING_INTERNAL_SURVEY_RESPONSE',
] as const;

/** Venues: a venue asks to buy a plan from duncit.com/solutions/plans (Contact for purchase). */
export const VENUES_ALERT_EVENTS = ['VENUES_PLAN_REQUEST'] as const;

export type SlackAlertEvent =
  | (typeof SUPPORT_ALERT_EVENTS)[number]
  | (typeof FINANCE_ALERT_EVENTS)[number]
  | (typeof ONBOARDING_ALERT_EVENTS)[number]
  | (typeof VENUES_ALERT_EVENTS)[number];

const EVENTS_BY_PORTAL: Readonly<Record<SlackAlertPortal, readonly SlackAlertEvent[]>> = {
  SUPPORT: SUPPORT_ALERT_EVENTS,
  FINANCE: FINANCE_ALERT_EVENTS,
  ONBOARDING: ONBOARDING_ALERT_EVENTS,
  VENUES: VENUES_ALERT_EVENTS,
};

export type SlackAlertStatus = 'SENT' | 'FAILED';

/** One console's events, in the order its settings page lists them. */
export const slackAlertEventsOf = (portal: SlackAlertPortal): readonly SlackAlertEvent[] => EVENTS_BY_PORTAL[portal];

/** A channel as the alert settings list it (a subset of {@link SlackChannel}). */
export type SlackAlertChannel = Pick<SlackChannel, 'id' | 'name' | 'is_private' | 'is_member'>;

export interface SlackAlertRoute {
  event: SlackAlertEvent;
  /** Empty when the event is not posted. */
  channel_id: string;
  channel_name: string;
  updated_at?: string | null;
}

export interface SlackAlertSettings {
  portal: SlackAlertPortal;
  slack_configured: boolean;
  error: string;
  channels: SlackAlertChannel[];
  routes: SlackAlertRoute[];
}

export interface SlackAlertRouteInput {
  event: SlackAlertEvent;
  channel_id: string;
}

/** One row of the Slack logs table, as the Communications portal's Slack logs query selects it. */
export interface SlackAlertLog {
  id: string;
  event: SlackAlertEvent;
  portal: SlackAlertPortal;
  status: SlackAlertStatus;
  channel_name: string;
  permalink: string;
  error: string;
  reference: string;
  title: string;
  summary: string;
  link_url: string;
  created_at: string;
}

export interface SlackAlertLogSummary {
  total: number;
  sent: number;
  failed: number;
  support: number;
  finance: number;
  /** Older servers do not send it. */
  onboarding?: number;
  /** Older servers do not send it. */
  venues?: number;
}

/**
 * The channels to offer for one event.
 *
 * A saved channel the bot can no longer see stays at the top of the list:
 * dropping it would silently reset the picker to "Off" and make staff believe
 * nothing was ever chosen.
 */
export const slackAlertChannelOptions = (
  channels: readonly SlackAlertChannel[],
  saved: Pick<SlackAlertRoute, 'channel_id' | 'channel_name'> | undefined
): SlackAlertChannel[] => {
  const id = saved?.channel_id ?? '';
  if (!id || channels.some((c) => c.id === id)) return [...channels];
  return [{ id, name: saved?.channel_name || id, is_private: false, is_member: false }, ...channels];
};

/** The saved channel of every event in `events` ('' when off). */
export const slackAlertDraft = (
  events: readonly SlackAlertEvent[],
  routes: readonly SlackAlertRoute[]
): Record<string, string> =>
  Object.fromEntries(
    events.map((event) => [event, routes.find((r) => r.event === event)?.channel_id ?? ''])
  );

/** Only the events whose channel changed, as the mutation's `routes` input. */
export const slackAlertChanges = (
  events: readonly SlackAlertEvent[],
  draft: Record<string, string>,
  saved: Record<string, string>
): SlackAlertRouteInput[] =>
  events
    .filter((event) => (saved[event] ?? '') !== (draft[event] ?? ''))
    .map((event) => ({ event, channel_id: draft[event] ?? '' }));
