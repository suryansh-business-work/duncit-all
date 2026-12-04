/**
 * Club WhatsApp automation: the vocabulary every file of the module shares.
 *
 * It is event-driven. Nothing here runs on a timetable of its own: a message
 * goes out only after something happened (a member joined, a booking was
 * confirmed), and several such events in a short window become ONE message.
 */

export const CLUB_WA_TRIGGERS = [
  'MEMBER_JOINED',
  'FREE_BOOKING_CONFIRMED',
  'PAID_BOOKING_CONFIRMED',
  'POD_PUBLISHED',
  'POD_SOLD_OUT',
  'ATTENDEE_BACKOUT',
  'REFUND_PROCESSED',
  'POD_CANCELLED',
  'POD_RESCHEDULED',
  'POD_REMINDER',
] as const;
export type ClubWaTrigger = (typeof CLUB_WA_TRIGGERS)[number];

/** Only the joining triggers are on when a club switches automation on; every other one waits for a person. */
export const DEFAULT_TRIGGERS: Readonly<Record<ClubWaTrigger, boolean>> = {
  MEMBER_JOINED: true,
  FREE_BOOKING_CONFIRMED: true,
  PAID_BOOKING_CONFIRMED: true,
  POD_PUBLISHED: false,
  POD_SOLD_OUT: false,
  ATTENDEE_BACKOUT: false,
  REFUND_PROCESSED: false,
  POD_CANCELLED: false,
  POD_RESCHEDULED: false,
  POD_REMINDER: false,
};

/** Triggers whose message is the pod announcement with its attendee list. */
export const ANNOUNCEMENT_TRIGGERS: ReadonlySet<ClubWaTrigger> = new Set([
  'FREE_BOOKING_CONFIRMED',
  'PAID_BOOKING_CONFIRMED',
  'POD_PUBLISHED',
  'POD_SOLD_OUT',
  'ATTENDEE_BACKOUT',
  'REFUND_PROCESSED',
  'POD_RESCHEDULED',
  'POD_REMINDER',
]);

export const CLUB_WA_PROVIDERS = ['OPENWA', 'AISENSY'] as const;
export type ClubWaProvider = (typeof CLUB_WA_PROVIDERS)[number];

/** Minutes events are gathered before one message goes out. */
export const BATCH_WINDOWS = [1, 5, 10, 15, 30] as const;
export const DEFAULT_BATCH_MINUTES = 5;
/** Least time between two automated messages to the same group. */
export const DEFAULT_MIN_INTERVAL_MINUTES = 10;
export const MIN_INTERVAL_BOUNDS = { min: 1, max: 1440 } as const;

export const MAX_DESTINATIONS = 10;

/**
 * When a club's followers hear on WhatsApp that someone booked a pod: never (the default), at
 * every booking, or at every Nth. Each goes out on AiSensy's approved USER_CLUB_POD_UPDATE template,
 * once per person per count, never to someone already in the pod.
 */
export const FOLLOWER_UPDATE_MODES = ['OFF', 'EVERY_JOIN', 'EVERY_N_JOINS'] as const;
export type FollowerUpdateMode = (typeof FOLLOWER_UPDATE_MODES)[number];
export const DEFAULT_FOLLOWER_UPDATE_EVERY = 5;
export const FOLLOWER_UPDATE_EVERY_BOUNDS = { min: 2, max: 100 } as const;

export const ATTENDEE_NAME_DISPLAYS = ['FIRST_NAME', 'FULL_NAME', 'ANONYMOUS'] as const;
export type AttendeeNameDisplay = (typeof ATTENDEE_NAME_DISPLAYS)[number];
/** What a member who never chose is shown as (user decision, 2026-12-02). */
export const DEFAULT_NAME_DISPLAY: AttendeeNameDisplay = 'FIRST_NAME';

export const EVENT_STATUSES = ['PENDING', 'SENT', 'SUPPRESSED', 'SKIPPED', 'FAILED'] as const;
export type ClubWaEventStatus = (typeof EVENT_STATUSES)[number];

/** A dispatch that claimed a destination this long ago and never finished is treated as lost. */
export const CLAIM_LEASE_MS = 5 * 60_000;
export const MAX_ATTEMPTS = 5;
export const TICK_MS = 30_000;

export const MINUTE_MS = 60_000;
