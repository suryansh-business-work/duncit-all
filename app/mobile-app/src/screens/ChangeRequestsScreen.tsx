import type { PodChangeRole } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { StackScreen } from '@/components/StackScreen';
import { ChangeRequestBoard } from '@/components/change-requests/ChangeRequestBoard';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/**
 * Change Requests — the RN twin of mWeb's /change-requests page (rule 27).
 *
 * ONE screen for all three roles rather than three: a person can be a venue
 * owner AND a host, and the thing they came here for — "what is waiting on me"
 * — is the same list either way. It is also where the offer's push
 * notification, its email CTA and its WhatsApp link all land, so it must answer
 * for whoever taps it. Each studio's menu opens it filtered to that studio
 * instead (the role screens below), as the Partner app does.
 */
function ChangeRequestsBody({ role, testID }: Readonly<{ role?: PodChangeRole; testID: string }>) {
  const { t } = useTranslation();

  return (
    <StackScreen title={t('changeRequest.sectionTitle')} testID={testID}>
      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
      >
        <ChangeRequestBoard role={role} testID={role ? `change-requests-${role}` : undefined} />
      </RefreshScrollView>
    </StackScreen>
  );
}

export function ChangeRequestsScreen() {
  return <ChangeRequestsBody testID="change-requests-screen" />;
}

/** /venues/change-requests — the Venue Studio's own. */
export function VenueChangeRequestsScreen() {
  return <ChangeRequestsBody role="VENUE" testID="venue-change-requests-screen" />;
}

/** /host/change-requests — the Host Studio's own. */
export function HostChangeRequestsScreen() {
  return <ChangeRequestsBody role="HOST" testID="host-change-requests-screen" />;
}

/** /clubs/change-requests — the Club Admin Studio's own. */
export function ClubChangeRequestsScreen() {
  return <ChangeRequestsBody role="CLUB_ADMIN" testID="club-change-requests-screen" />;
}
