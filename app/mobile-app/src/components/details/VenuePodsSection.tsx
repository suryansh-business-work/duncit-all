import { useEffect, useState } from 'react';
import { Spinner, YStack } from 'tamagui';
import { nothingUpcoming } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { SectionHeader } from '@/components/SectionHeader';
import { ClubPodsSchedule } from '@/components/details/club/ClubPodsSchedule';
import { RequestEventCard } from '@/components/event-request';
import { MobileVenuePodsDocument } from '@/graphql/hosts-venues';
import { useDetailNav } from '@/hooks/useDetailNav';
import type { ClubPod } from '@/hooks/useDetails';
import { graphqlRequest } from '@/services/graphql.client';
import { useLoadingRegion } from '@/components/Skeleton';

/** "Pods at this venue" — every live pod hosted at the venue, in the same
 * Happening soon / Upcoming / Previous rails as the club page. Given the
 * venue's name (its own page), nothing coming up offers "Request an event".
 * mWeb twin: venues-page/VenuePodsSection. */
export function VenuePodsSection({
  venueId,
  title = 'Pods at this venue',
  venueName,
  onLoaded,
}: Readonly<{
  venueId: string;
  title?: string;
  venueName?: string;
  /** Hands the loaded pods up, so the venue page can count them without asking again. */
  onLoaded?: (pods: ClubPod[]) => void;
}>) {
  const loadingRegion = useLoadingRegion();
  const { openPod } = useDetailNav();
  const [pods, setPods] = useState<ClubPod[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    graphqlRequest(MobileVenuePodsDocument, { venueId }, { auth: true })
      .then((d) => {
        if (!active) return;
        setPods(d.pods as ClubPod[]);
        onLoaded?.(d.pods as ClubPod[]);
      })
      .catch(() => undefined)
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [venueId, onLoaded]);

  return (
    <YStack gap={10} testID="venue-pods-section">
      <SectionHeader title={title} />
      {isLoading ? (
        <Spinner {...loadingRegion} testID="venue-pods-loading" color="$primary" />
      ) : null}
      {!isLoading && pods.length === 0 ? (
        <EmptyState
          testID="venue-no-pods"
          icon="event-busy"
          title="No pods hosted at this venue yet."
        />
      ) : null}
      {!isLoading && pods.length > 0 ? (
        <ClubPodsSchedule
          pods={pods}
          onOpenPod={(pod) => openPod(pod.club_slug, pod.pod_id, pod.id)}
        />
      ) : null}
      {!isLoading && venueName !== undefined && nothingUpcoming(pods) ? (
        <RequestEventCard targetType="VENUE" targetId={venueId} targetName={venueName} />
      ) : null}
    </YStack>
  );
}
