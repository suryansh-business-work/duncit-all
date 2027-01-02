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

/** The words that head each role's card and its sheet. */
export const ROLE_META: Readonly<Record<LiveRole, { labelKey: string }>> = {
  host: { labelKey: 'mweb.liveRoles.hostingNow' },
  venue: { labelKey: 'mweb.liveRoles.venueLabel' },
  clubAdmin: { labelKey: 'mweb.liveRoles.clubsLive' },
  ticket: { labelKey: 'mweb.liveRoles.ticketLabel' },
};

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

/** The space inside the venue, the venue, or both. */
export const livePlace = (pod: Pick<LivePod, 'space_name' | 'venue_name'>): string =>
  [pod.space_name, pod.venue_name].filter(Boolean).join(' · ');

/** How long until a pod starts; null once it has (or when the time cannot be read). */
export function untilStart(startsAt: string, now: number): { hours: number; minutes: number } | null {
  const total = Math.ceil((new Date(startsAt).getTime() - now) / 60_000);
  if (!(total > 0)) return null;
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Where a role's pods are: each venue's name, once. */
export function venueNames(pods: readonly LivePod[]): string[] {
  return [...new Set(pods.flatMap((pod) => (pod.venue_name ? [pod.venue_name] : [])))];
}
