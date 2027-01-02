import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';

import { PillTabs, type PillTab } from '@/components/PillTabs';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useClubHostPods, type HostPodsTab } from '@/hooks/useClubHostPods';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { LoadErrorNotice } from '../LoadErrorNotice';
import { LoadMoreButton } from '../LoadMoreButton';
import { RowDivider } from '../NavRow';
import { ClubPodRow } from '../pods/ClubPodRow';
import { RiseItem } from '@/animations/RiseItem';

const TABS: readonly PillTab<HostPodsTab>[] = [
  { key: 'upcoming', labelKey: 'clubAdmin.hosts.tabUpcoming' },
  { key: 'past', labelKey: 'clubAdmin.hosts.tabPast' },
];

interface Props {
  clubId: string;
  hostId: string;
}

/**
 * The host's pods in this club, Upcoming and Past — the twin of the console's
 * HostPodsTabs (rule 27). Native has no URL to hold the tab, so it lives in
 * state. Rows are the club pods list's own, read-only here; a row opens the
 * club-scoped pod detail.
 */
export function HostPodsTabs({ clubId, hostId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [tab, setTab] = useState<HostPodsTab>('upcoming');
  const pods = useClubHostPods(clubId, hostId, tab);
  const empty = !pods.isLoading && !pods.hasError && pods.rows.length === 0;

  return (
    <YStack gap={12} testID="club-host-pods">
      <PillTabs
        tabs={TABS}
        value={tab}
        onChange={setTab}
        ariaLabel={t('clubAdmin.clubs.pods')}
        testIDPrefix="club-host-tab"
      />
      {pods.isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="club-host-pods-loading"
          color="$primary"
        />
      ) : null}
      {pods.hasError ? (
        <LoadErrorNotice testID="club-host-pods-error" onRetry={pods.refetch} />
      ) : null}
      {empty ? (
        <Text testID="club-host-pods-empty" fontSize={14} color="$muted" textAlign="center">
          {tab === 'upcoming' ? t('clubAdmin.hosts.noUpcoming') : t('clubAdmin.hosts.noPast')}
        </Text>
      ) : null}
      {pods.rows.length > 0 ? (
        <SurfaceCard padding={0} overflow="hidden">
          {pods.rows.map((pod, index) => (
            <RiseItem key={pod.id} index={index}>
              {index > 0 ? <RowDivider /> : null}
              <ClubPodRow
                pod={pod}
                when={formatDateTime(pod.pod_date_time)}
                testID={`club-host-pod-${pod.id}`}
                onOpen={() => navigation.navigate('ClubPodDetails', { clubId, podId: pod.id })}
              />
            </RiseItem>
          ))}
        </SurfaceCard>
      ) : null}
      {pods.hasMore ? (
        <LoadMoreButton
          testID="club-host-pods-more"
          busy={pods.isLoadingMore}
          onPress={pods.loadMore}
        />
      ) : null}
    </YStack>
  );
}
