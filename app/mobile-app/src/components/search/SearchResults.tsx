import { useState } from 'react';
import { Spinner, YStack } from 'tamagui';

import { SearchResultsSection } from './SearchResultsSection';
import { SearchEmptyState } from './SearchEmptyState';
import { SearchSortSheet } from './SearchSortSheet';
import { SearchFilterSheet } from './SearchFilterSheet';
import { sortClubResults, type SearchSort } from '@/utils/search-sort';
import type { SearchCategory, SearchClubResult } from '@/hooks/useSearch';
import { PodOrderingInfo } from '@/components/pod-ordering/PodOrderingInfo';
import { useTranslation } from '@/hooks/useTranslation';
import { FilterSortPills } from '@/components/FilterSortPills';

type SearchPod = SearchClubResult['upcoming_pods'][number];

interface Props {
  happening: SearchClubResult[];
  moreClubs: SearchClubResult[];
  loading: boolean;
  keyword: string;
  sort: SearchSort;
  onSortChange: (next: SearchSort) => void;
  categories: SearchCategory[];
  categoryId: string;
  onCategoryChange: (next: string) => void;
  categoryNameOf: (club: SearchClubResult['club']) => string | null;
  onOpenClub: (clubSlug: string) => void;
  onOpenPod: (pod: SearchPod) => void;
  onShareIdea: () => void;
  onEarn: () => void;
}

export function SearchResults({
  happening,
  moreClubs,
  loading,
  keyword,
  sort,
  onSortChange,
  categories,
  categoryId,
  onCategoryChange,
  categoryNameOf,
  onOpenClub,
  onOpenPod,
  onShareIdea,
  onEarn,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const isEmpty = happening.length === 0 && moreClubs.length === 0;
  const filterActive = categoryId.length > 0;

  const sectionProps = { categoryNameOf, onOpenClub, onOpenPod };

  return (
    <YStack gap={20}>
      <FilterSortPills
        filterTestID="search-filter-button"
        sortTestID="search-sort-button"
        filterActive={filterActive}
        onFilter={() => setFilterOpen(true)}
        onSort={() => setSortOpen(true)}
        trailing={<PodOrderingInfo list="search" />}
      />

      {loading && isEmpty ? (
        <YStack alignItems="center" paddingVertical={24}>
          <Spinner
            testID="search-loading"
            role="progressbar"
            aria-label={t('mweb.a11y.loading')}
            color="$primary"
          />
        </YStack>
      ) : null}

      {!loading && isEmpty ? (
        <SearchEmptyState
          variant={filterActive ? 'empty-category' : 'no-results'}
          keyword={keyword}
          onShareIdea={onShareIdea}
          onEarn={onEarn}
          onExploreCategories={() => onCategoryChange('')}
        />
      ) : null}

      <SearchResultsSection
        heading={t('mweb.search.exploreExperiencesHappeningSoon')}
        results={sortClubResults(happening, sort)}
        testID="search-happening"
        {...sectionProps}
      />
      <SearchResultsSection
        heading={t('mweb.search.moreClubsWorthExploring')}
        results={sortClubResults(moreClubs, sort)}
        testID="search-more"
        {...sectionProps}
      />

      <SearchSortSheet
        open={sortOpen}
        value={sort}
        onClose={() => setSortOpen(false)}
        onSelect={onSortChange}
      />
      <SearchFilterSheet
        open={filterOpen}
        categories={categories}
        categoryId={categoryId}
        onClose={() => setFilterOpen(false)}
        onSelect={onCategoryChange}
      />
    </YStack>
  );
}
