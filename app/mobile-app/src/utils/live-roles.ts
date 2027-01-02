import type { MobileMyLiveRolesQuery } from '@/generated/graphql/graphql';

export type MyLiveRoles = MobileMyLiveRolesQuery['myLiveRoles'];

export interface LiveContact {
  name: string;
  phone?: string | null;
}

/** One live pod, as any of the four roles is given it. */
export interface LivePod {
  pod_id: string;
  title: string;
  venue_name?: string | null;
  space_name?: string | null;
  starts_at: string;
  guest_count: number;
  attended_count: number;
  guest_names?: string[];
  host?: LiveContact | null;
  venue?: LiveContact | null;
  club_admin?: LiveContact | null;
}

export type LiveRole = 'host' | 'venue' | 'clubAdmin' | 'ticket';

export interface LiveRoleGroup {
  role: LiveRole;
  pods: LivePod[];
}

/** The order the cards sit in: the jobs first, the member's own ticket last. */
const ROLE_FIELDS: readonly (readonly [LiveRole, keyof MyLiveRoles])[] = [
  ['host', 'hosting'],
  ['venue', 'venue'],
  ['clubAdmin', 'club_admin'],
  ['ticket', 'attending'],
];

/** One group per role that has something live; nothing for a role that has not. */
export function liveRoleGroups(roles: MyLiveRoles | null): LiveRoleGroup[] {
  if (!roles) return [];
  return ROLE_FIELDS.map(([role, field]) => ({ role, pods: roles[field] as LivePod[] })).filter(
    (group) => group.pods.length > 0,
  );
}

/** The space inside the venue, the venue, or both: "Rooftop · Blue Tokai". */
export function livePlace(pod: Readonly<LivePod>): string {
  return [pod.space_name, pod.venue_name].filter(Boolean).join(' · ');
}
