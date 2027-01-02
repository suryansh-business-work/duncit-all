import type { SvgIconComponent } from '@mui/icons-material';
import ConfirmationNumberIcon from '@mui/icons-material/ConfirmationNumber';
import GroupsIcon from '@mui/icons-material/Groups';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import StorefrontIcon from '@mui/icons-material/Storefront';
import type { LiveContact as Contact, LivePodSummary } from '@duncit/gql-types';

export type LiveContact = Pick<Contact, 'name' | 'phone'>;

/** One live pod, as the bar reads it for any of the four parts. */
export type LivePod = Pick<
  LivePodSummary,
  'pod_id' | 'title' | 'venue_name' | 'space_name' | 'starts_at' | 'guest_count' | 'attended_count'
> & {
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

/** Each part's glyph and the words that head its card and its sheet. */
export const ROLE_META: Readonly<Record<LiveRole, { Icon: SvgIconComponent; labelKey: string }>> = {
  host: { Icon: QrCodeScannerIcon, labelKey: 'mweb.liveRoles.hostLabel' },
  venue: { Icon: StorefrontIcon, labelKey: 'mweb.liveRoles.venueLabel' },
  clubAdmin: { Icon: GroupsIcon, labelKey: 'mweb.liveRoles.clubAdminLabel' },
  ticket: { Icon: ConfirmationNumberIcon, labelKey: 'mweb.liveRoles.ticketLabel' },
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
