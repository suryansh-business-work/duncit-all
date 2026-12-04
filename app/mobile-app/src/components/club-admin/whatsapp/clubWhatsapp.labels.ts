import type { ClubWaFollowerMode, ClubWaTrigger } from '@duncit/forms/schemas';

/**
 * The copy keys of the club WhatsApp screen's enumerated values — the same
 * `directory.clubs.whatsapp.*` keys the MUI panel resolves (rule 27), spelled
 * out so the copy gates can see each one is used.
 */

export const TRIGGER_LABEL: Readonly<Record<ClubWaTrigger, string>> = {
  MEMBER_JOINED: 'directory.clubs.whatsapp.trigger.MEMBER_JOINED',
  FREE_BOOKING_CONFIRMED: 'directory.clubs.whatsapp.trigger.FREE_BOOKING_CONFIRMED',
  PAID_BOOKING_CONFIRMED: 'directory.clubs.whatsapp.trigger.PAID_BOOKING_CONFIRMED',
  POD_PUBLISHED: 'directory.clubs.whatsapp.trigger.POD_PUBLISHED',
  POD_SOLD_OUT: 'directory.clubs.whatsapp.trigger.POD_SOLD_OUT',
  ATTENDEE_BACKOUT: 'directory.clubs.whatsapp.trigger.ATTENDEE_BACKOUT',
  REFUND_PROCESSED: 'directory.clubs.whatsapp.trigger.REFUND_PROCESSED',
  POD_CANCELLED: 'directory.clubs.whatsapp.trigger.POD_CANCELLED',
  POD_RESCHEDULED: 'directory.clubs.whatsapp.trigger.POD_RESCHEDULED',
  POD_REMINDER: 'directory.clubs.whatsapp.trigger.POD_REMINDER',
};

export const FOLLOWER_MODE_LABEL: Readonly<Record<ClubWaFollowerMode, string>> = {
  OFF: 'directory.clubs.whatsapp.followers.OFF',
  EVERY_JOIN: 'directory.clubs.whatsapp.followers.EVERY_JOIN',
  EVERY_N_JOINS: 'directory.clubs.whatsapp.followers.EVERY_N_JOINS',
};

/** Problem codes the server sends, each with its own sentence; an unknown one is shown as sent. */
export const PROBLEM_LABEL: Readonly<Record<string, string>> = {
  ACCOUNT_DISCONNECTED: 'directory.clubs.whatsapp.accountProblem.ACCOUNT_DISCONNECTED',
  ACCOUNT_REMOVED: 'directory.clubs.whatsapp.accountProblem.ACCOUNT_REMOVED',
};
