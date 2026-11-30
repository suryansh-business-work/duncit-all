import { useEffect, useState } from 'react';
import { Spinner, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { nothingUpcoming } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { SectionHeader } from '@/components/SectionHeader';
import { useLoadingRegion } from '@/components/Skeleton';
import { ClubPodsSchedule } from '@/components/details/club/ClubPodsSchedule';
import { RequestEventCard } from '@/components/event-request';
import { MobileUserHostedPodsDocument } from '@/graphql/profile-pods';
import { useDetailNav } from '@/hooks/useDetailNav';
import type { ClubPod } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

interface Props {
  hostUserId: string;
  name: string;
  /** The host is looking at their own page: no "Request an event" of themselves. */
  ownPage: boolean;
}

/** The host's live pods in the Happening soon / Upcoming / Previous rails; with
 * nothing coming up, a visitor may request an event. mWeb twin:
 * host-page/HostPodsSection. */
export function HostPodsSection({ hostUserId, name, ownPage }: Readonly<Props>) {
  const { t } = useTranslation();
  const loadingRegion = useLoadingRegion();
  const { openPod } = useDetailNav();
  const [pods, setPods] = useState<ClubPod[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    graphqlRequest(MobileUserHostedPodsDocument, { user_id: hostUserId }, { auth: true })
      // The rails read the same card fields the club page's pods carry.
      .then((d) => active && setPods(d.pods as ClubPod[]))
      // The host's own details still stand; the empty state shows and the failure is logged.
      .catch((error: unknown) =>
        logs.mobileApp.warn('HostPodsSection', 'pods', { error, hostUserId }),
      )
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [hostUserId]);

  return (
    <YStack gap={10} testID="host-page-pods">
      <SectionHeader title={t('publicPage.hostPage.podsTitle', { vars: { name } })} />
      {isLoading ? (
        <Spinner {...loadingRegion} testID="host-page-pods-loading" color="$primary" />
      ) : null}
      {!isLoading && pods.length === 0 ? (
        <EmptyState
          testID="host-page-no-pods"
          icon="event-busy"
          title={t('publicPage.hostPage.noPods')}
        />
      ) : null}
      {!isLoading && pods.length > 0 ? (
        <ClubPodsSchedule
          pods={pods}
          onOpenPod={(pod) => openPod(pod.club_slug, pod.pod_id, pod.id)}
        />
      ) : null}
      {!isLoading && !ownPage && nothingUpcoming(pods) ? (
        <RequestEventCard targetType="HOST" targetId={hostUserId} targetName={name} />
      ) : null}
    </YStack>
  );
}
