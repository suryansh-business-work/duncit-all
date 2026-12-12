import { makeNativeParityPodConfig } from '../configs';

/** Native-parity pod form for Club Admins: venue slots, place charges, reel and
 * an optional assign-host picker (the server injects the admin when empty). A
 * picked host's venue-offer pricing switches price the venue quote, as the
 * saved offer is priced (club admins may ask the server for them). */
export const CLUB_ADMIN_POD_CONFIG = {
  ...makeNativeParityPodConfig({ showProducts: true }),
  quoteWithLeadHost: true,
  // A club admin can change what the pod's host cannot: say so under each such field.
  showHostLockedNotes: true,
};

/** Partner clubs (`myAdminClubs`, the host's club lookups) expose their linked
 * venue ids directly on `meetup_venues_id`. */
export const getClubVenueIds = (club: any): string[] => club?.meetup_venues_id ?? [];
