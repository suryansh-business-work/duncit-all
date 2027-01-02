import type { LiveRole } from '@/utils/live-roles';

/** The words that head each role's card and its sheet. */
export const ROLE_META: Readonly<Record<LiveRole, { labelKey: string }>> = {
  host: { labelKey: 'mweb.liveRoles.hostingNow' },
  venue: { labelKey: 'mweb.liveRoles.venueLabel' },
  clubAdmin: { labelKey: 'mweb.liveRoles.clubsLive' },
  ticket: { labelKey: 'mweb.liveRoles.ticketLabel' },
};
