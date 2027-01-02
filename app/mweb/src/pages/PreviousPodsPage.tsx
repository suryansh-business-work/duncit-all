import { useMemo } from 'react';
import { comparePods } from '@duncit/utils';
import PodListPage from './pod-list';
import { usePodListFilters } from './pod-list/usePodListFilters';
import FilterMenu from './home-page/FilterMenu';
import { useHomeData } from './home-page/useHomeData';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  superCategorySlug: string;
  locationId: string;
  zoneName: string;
}

/** Dedicated page listing pods that have already taken place (past date) for the
 * selected city/super-category — reached from the Home "Previous Pods" section. */
export default function PreviousPodsPage({ superCategorySlug, locationId, zoneName }: Readonly<Props>) {
  const { t } = useTranslation();
  // Newest first is how Home's rail reads, so the "See all" jump lands right.
  const f = usePodListFilters('DATE_DESC');
  // useHomeData already applies category/price/date, so this page narrows
  // through the same rules Home uses — no second implementation. It hands the
  // past pods over newest first; the chosen order is applied here.
  const { previousPods, loading, error, categoryChips } = useHomeData({
    superCategorySlug,
    locationId,
    zoneName,
    categoryId: f.categoryId,
    priceFilter: f.priceFilter,
    dateFilter: f.dateFilter,
    sortBy: f.sortBy,
  });
  const sortedPods = useMemo(
    () => [...previousPods].sort((a, b) => comparePods(a, b, f.sortBy)),
    [previousPods, f.sortBy]
  );

  return (
    <PodListPage
      list="previous"
      title={t('mweb.home.previousPodsTitle')}
      pods={sortedPods}
      loading={loading}
      error={error}
      emptyText={t('mweb.home.previousPodsEmpty')}
      filterAction={
        <FilterMenu
          open={f.open}
          onOpenChange={f.setOpen}
          categoryChips={categoryChips}
          categoryId={f.categoryId}
          setCategoryId={f.setCategoryId}
          priceFilter={f.priceFilter}
          setPriceFilter={f.setPriceFilter}
          dateFilter={f.dateFilter}
          setDateFilter={f.setDateFilter}
          sortBy={f.sortBy}
          setSortBy={f.setSortBy}
          locationId={locationId}
          defaultSort="DATE_DESC"
        />
      }
    />
  );
}
