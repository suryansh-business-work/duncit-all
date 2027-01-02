import { useMemo } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';

import { HomeFilterButton } from '@/components/home/HomeFilterButton';
import { HomeFilterSheet } from '@/components/home/HomeFilterSheet';
import { PodListView } from '@/components/pod-list/PodListView';
import { usePodListFilters } from '@/components/pod-list/usePodListFilters';
import { PodOrderingInfo } from '@/components/pod-ordering/PodOrderingInfo';
import { StackScreen } from '@/components/StackScreen';
import { useHomeFeed } from '@/hooks/useHomeFeed';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { comparePods } from '@/utils/home-filters';

/** Dedicated page of pods that have already taken place (past date) for the
 * selected city/super-category — reached from the Home "Previous Pods" section. */
export function PreviousPodsScreen() {
  const { t } = useTranslation();
  // Newest first is how Home's rail reads, so the "See all" jump lands right.
  const podFilters = usePodListFilters('DATE_DESC');
  // The feed hook already applies category/price/date, so the list here narrows
  // through the same rules Home uses — no second implementation. It hands the
  // past pods over newest first; the chosen order is applied here.
  const { previousPods, categoryChips, hasContent } = useHomeFeed(
    podFilters.categoryId,
    podFilters.filters,
  );
  const { sort } = podFilters.filters;
  const sortedPods = useMemo(
    () => [...previousPods].sort((a, b) => comparePods(a, b, sort)),
    [previousPods, sort],
  );
  const route = useRoute<RouteProp<RootStackParamList, 'PreviousPods'>>();

  return (
    <StackScreen
      title={t('mweb.home.previousPodsTitle')}
      titleAfter={<PodOrderingInfo list="previous" />}
      testID="previous-pods-screen"
    >
      <PodListView
        pods={sortedPods}
        initialIndex={route.params?.initialIndex}
        emptyText={t('mweb.home.previousPodsEmpty')}
        testID="previous-pods"
        filterAction={
          <HomeFilterButton
            count={podFilters.count}
            disabled={!hasContent}
            onPress={() => podFilters.setOpen(true)}
          />
        }
      />
      <HomeFilterSheet
        open={podFilters.open}
        onClose={() => podFilters.setOpen(false)}
        categoryChips={categoryChips}
        categoryId={podFilters.categoryId}
        onCategory={podFilters.setCategoryId}
        filters={podFilters.filters}
        onChange={podFilters.setFilters}
        onReset={podFilters.reset}
        defaultSort="DATE_DESC"
      />
    </StackScreen>
  );
}
