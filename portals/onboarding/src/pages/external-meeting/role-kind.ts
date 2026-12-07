import type { MeetingKind } from '@duncit/earn-meeting';

/**
 * The `:role` part of a public booking link (`/external/meeting-schedule/venue`)
 * and the kind of onboarding call it books. The slugs are the link contract the
 * onboarding team shares; the kinds are the server's `MeetingKind`.
 */
const ROLE_KINDS: Readonly<Record<string, MeetingKind>> = {
  'club-admin': 'CLUB_ADMIN',
  venue: 'VENUE',
  host: 'HOST',
  brand: 'ECOMM',
  freelancer: 'FREELANCER',
};

/** The call a link books, or null when the link names no role this page knows. */
export const roleToKind = (role: string | undefined): MeetingKind | null =>
  role && Object.hasOwn(ROLE_KINDS, role) ? ROLE_KINDS[role] : null;
