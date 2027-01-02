import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, Stack } from '@mui/material';
import PullToRefreshIndicator from '../../components/PullToRefreshIndicator';
import TipsLoader from '../../components/TipsLoader';
import HostRequestActions from '../../components/host-request-toast/HostRequestActions';
import { usePullToRefresh } from '../../hooks/usePullToRefresh';
import { useTranslation } from '../../i18n/useTranslation';
import ClubAdminCard from './ClubAdminCard';
import OwnVenueReviewCard from './OwnVenueReviewCard';
import PendingBanner from './PendingBanner';
import PodPendingHeader from './PodPendingHeader';
import PodPendingSummaryCard from './PodPendingSummaryCard';
import VenueOfferCard from './VenueOfferCard';
import VenuePendingCard from './VenuePendingCard';
import { HOST_POD_PENDING_VIEW, type PodPendingView } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** Waiting page a host lands on after creating a pod whose venue offer is
 * PENDING — banner + pod summary + the offer (the venue's counter to accept or
 * reject) + venue contact + club-admin help cards.
 *
 * The venue's answer arrives outside this page, so it carries both ways to ask
 * again: the header's refresh button and a pull-down over the content. Once the
 * slot is approved the amber badge and banner turn green on the next refetch.
 * mWeb twin of the native PodPendingScreen (rule 27). */
export default function PodPendingPage() {
  const { t } = useTranslation();
  const { podId } = useParams<{ podId: string }>();
  const { data, loading, error, refetch } = useQuery<any>(HOST_POD_PENDING_VIEW, {
    variables: { pod_doc_id: podId },
    skip: !podId,
    fetchPolicy: 'cache-and-network',
  });
  const view: PodPendingView | undefined = data?.hostPodPendingView;
  const { anchorRef, pull, refreshing, refresh } = usePullToRefresh(refetch);
  // Rejected, countered or cancelled by the clock: another venue, or a word with this one.
  const needsHost = view?.pod.venue_approval_status === 'DECLINED' || view?.request_update?.kind === 'COUNTERED';

  let body: ReactNode;
  if (loading && !view) {
    body = <TipsLoader testId="pod-pending-loading" />;
  } else if (error || !view) {
    body = (
      <Alert severity="error" data-testid="pod-pending-error">
        {error?.message ?? t('mweb.podPending.loadFailed')}
      </Alert>
    );
  } else {
    body = (
      <>
        {/* The host's own venue waits on Duncit, not on a venue partner. */}
        {view.pod.host_venue ? (
          <OwnVenueReviewCard podId={view.pod.id} venue={view.pod.host_venue} onSent={refetch} />
        ) : (
          <PendingBanner status={view.pod.venue_approval_status} update={view.request_update?.kind} />
        )}
        {needsHost && view.venue && (
          <HostRequestActions
            podId={view.pod.id}
            update={view.request_update ?? null}
            venueId={view.venue.venue_id}
            onSent={refetch}
          />
        )}
        <PodPendingSummaryCard view={view} />
        <VenueOfferCard
          podId={view.pod.id}
          podTitle={view.pod.pod_title}
          venueName={view.venue?.venue_name ?? view.pod.place_label ?? ''}
          podIsFree={view.pod.pod_type === 'FREE'}
          onAnswered={refetch}
        />
        {view.venue && (
          <VenuePendingCard
            venue={view.venue}
            status={view.pod.venue_approval_status}
            update={view.request_update?.kind}
          />
        )}
        {view.club_admin && <ClubAdminCard admin={view.club_admin} />}
      </>
    );
  }

  return (
    <Stack
      ref={anchorRef}
      spacing={2.5}
      data-testid="pod-pending-page"
      sx={{ p: 2, maxWidth: 720, mx: 'auto', minHeight: '100%', ...RISE_CHILDREN_SX }}
    >
      <PodPendingHeader
        external={view ? Boolean(view.pod.host_venue) : undefined}
        refreshing={refreshing}
        onRefresh={refresh}
      />
      <PullToRefreshIndicator
        pull={pull}
        refreshing={refreshing}
        label={t('mweb.podPending.refresh')}
      />
      {body}
    </Stack>
  );
}
