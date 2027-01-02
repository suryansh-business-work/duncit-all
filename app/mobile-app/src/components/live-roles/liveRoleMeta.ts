import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';

import type { LiveRole } from '@/utils/live-roles';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** Each role's glyph and the words that head its card and its sheet. */
export const ROLE_META: Readonly<Record<LiveRole, { icon: IconName; labelKey: string }>> = {
  host: { icon: 'qr-code-scanner', labelKey: 'mweb.liveRoles.hostLabel' },
  venue: { icon: 'storefront', labelKey: 'mweb.liveRoles.venueLabel' },
  clubAdmin: { icon: 'groups', labelKey: 'mweb.liveRoles.clubAdminLabel' },
  ticket: { icon: 'confirmation-number', labelKey: 'mweb.liveRoles.ticketLabel' },
};
