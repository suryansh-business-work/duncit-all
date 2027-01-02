import type { ReactNode } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { HostRequestActions } from '@/components/host-request-toast/HostRequestActions';
import { toHostUpdate } from '@/components/host-request-toast/toHostUpdate';

import {
  ClubAdminCard,
  OwnVenueReviewCard,
  PendingBanner,
  PodPendingSummaryCard,
  RefreshAction,
  VenueOfferCard,
  VenuePendingCard,
} from '@/components/pod-pending';
import { StackScreen } from '@/components/StackScreen';
import { PodType, PodVenueApproval } from '@/generated/graphql/graphql';
import { usePodPendingView } from '@/hooks/usePodPendingView';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { toErrorMessage } from '@/utils/errors';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { TipsLoader } from '@/components/TipsLoader';

/** Waiting screen a host lands on after creating a pod whose venue offer is
 * PENDING — banner + pod summary + the offer (the venue's counter to accept or
 * reject, or counter back) + venue contact + club-admin help cards.
 *
 * The venue answers outside the app, so the screen carries both ways to ask
 * again: the back-bar's refresh button and a pull-down over the content. Once
 * the slot is approved the amber badge and banner turn green on the next load.
 * RN twin of mWeb's post-create pending page (rule 27). */
export function PodPendingScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'PodPending'>>();
  const podId = route.params?.podId ?? '';
  const { view, isLoading, isRefreshing, error, refetch } = usePodPendingView(podId);
  const { t } = useTranslation();

  // The screen owns its own errors (they land in `error`), so a rejection here
  // would only be the request already reported on screen.
  const refresh = () => {
    refetch().catch(() => undefined);
  };

  // Rejected, countered or cancelled by the clock: another venue, or a word with this one.
  const update = view?.request_update ? toHostUpdate(view.request_update) : null;
  const needsHost =
    view?.pod.venue_approval_status === PodVenueApproval.Declined || update?.kind === 'COUNTERED';

  let body: ReactNode;
  if (isLoading) {
    body = <TipsLoader testID="pod-pending-loading" />;
  } else if (error || !view) {
    body = (
      <Text
        role="alert"
        testID="pod-pending-error"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$danger"
      >
        {toErrorMessage(error, t('mweb.podPending.loadFailed'))}
      </Text>
    );
  } else {
    body = (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
          gap: 20,
        }}
      >
        {/* The host's own venue waits on Duncit, not on a venue partner. */}
        {view.pod.host_venue ? (
          <OwnVenueReviewCard podId={view.pod.id} venue={view.pod.host_venue} onSent={refresh} />
        ) : (
          <PendingBanner status={view.pod.venue_approval_status} update={update?.kind} />
        )}
        {needsHost && view.venue ? (
          <HostRequestActions
            podId={view.pod.id}
            update={update}
            venueId={view.venue.venue_id}
            onSent={refresh}
          />
        ) : null}
        <PodPendingSummaryCard view={view} />
        <VenueOfferCard
          podId={view.pod.id}
          podTitle={view.pod.pod_title}
          venueName={view.venue?.venue_name ?? view.pod.place_label ?? ''}
          podIsFree={view.pod.pod_type === PodType.Free}
          onAnswered={refresh}
        />
        {view.venue ? (
          <VenuePendingCard
            venue={view.venue}
            status={view.pod.venue_approval_status}
            update={update?.kind}
          />
        ) : null}
        {view.club_admin ? <ClubAdminCard admin={view.club_admin} /> : null}
      </RefreshScrollView>
    );
  }

  // No title until the pod is loaded: which one it takes depends on its venue.
  const titleKey = view?.pod.host_venue ? 'mweb.hostVenue.pendingHeader' : 'mweb.podPending.title';

  return (
    <StackScreen
      title={view ? t(titleKey) : ''}
      testID="pod-pending-screen"
      right={<RefreshAction refreshing={isRefreshing} onPress={refresh} />}
    >
      {body}
    </StackScreen>
  );
}
