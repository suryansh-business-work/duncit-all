import type { LiveContact as Contact, LivePodSummary } from '@duncit/gql-types';

export type LiveContact = Pick<Contact, 'name' | 'phone'>;

/** One live pod, as the bar reads it for any of the four parts. */
export type LivePod = Pick<
  LivePodSummary,
  'pod_id' | 'title' | 'venue_name' | 'space_name' | 'starts_at' | 'guest_count' | 'attended_count'
> & {
  image_url?: string | null;
  ends_at?: string | null;
  guest_names?: string[];
  host?: LiveContact | null;
  venue?: LiveContact | null;
  club_admin?: LiveContact | null;
};

export interface LiveRoles {
  hosting: LivePod[];
  venue: LivePod[];
  club_admin: LivePod[];
  attending: LivePod[];
}

export type LiveRole = 'host' | 'venue' | 'clubAdmin' | 'ticket';

export interface LiveRoleGroup {
  role: LiveRole;
  pods: LivePod[];
}

/** The order the cards sit in: the jobs first, the member's own ticket last. */
const ROLE_FIELDS: readonly (readonly [LiveRole, keyof LiveRoles])[] = [
  ['host', 'hosting'],
  ['venue', 'venue'],
  ['clubAdmin', 'club_admin'],
  ['ticket', 'attending'],
];

/** One group per part that has something live; nothing for a part that has not. */
export function liveRoleGroups(roles: LiveRoles | null | undefined): LiveRoleGroup[] {
  if (!roles) return [];
  return ROLE_FIELDS.map(([role, field]) => ({ role, pods: roles[field] })).filter((group) => group.pods.length > 0);
}

export { ROLE_META, livePlace, untilStart, venueNames } from '@duncit/utils';
