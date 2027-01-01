import { useState } from 'react';

import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { YStack } from 'tamagui';

import type { RootStackParamList } from '@/navigation/types';

import { Reveal } from '@/animations/Reveal';
import { HomeSkeleton } from '@/components/Skeleton';
import { RefreshScrollView } from '@/components/PullToRefresh';

import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';
import { useBranding } from '@/hooks/useBranding';
import { useCategoryDarkIcons } from '@/hooks/useCategoryDarkIcons';
import { useDetailNav } from '@/hooks/useDetailNav';
import { useHomeFeed, type HomePod } from '@/hooks/useHomeFeed';
import { useHomeScrollTop } from '@/hooks/useHomeScrollTop';
import { TourAnchor } from '@/tours/TourAnchor';
import { useMe } from '@/hooks/useMe';
import { AdSlot } from '@/components/ads/AdSlot';
import { ClubRecommendationRow } from '@/components/home/ClubRecommendationRow';
import { CreatePodFab } from '@/components/home/CreatePodFab';
import { HappeningNearbySection } from '@/components/home/HappeningNearbySection';
import { HomeClubRails } from '@/components/home/HomeClubRails';
import { HomeAccountRows } from '@/components/home/HomeAccountRows';
import { HomeFilterSheet } from '@/components/home/HomeFilterSheet';
import { HomePromoCards } from '@/components/home/HomePromoCards';
import { AIRY_SPACE } from '@/components/ui-standard';
import { HomeSearchRow } from '@/components/home/HomeSearchRow';
import { HomeVibeChips } from '@/components/home/HomeVibeChips';
import { StickyCategoryBar } from '@/components/home/StickyCategoryBar';
import { useStickyCategories } from '@/components/home/useStickyCategories';
import { OngoingPodsRail } from '@/components/home/OngoingPodsRail';
import { PreviousPodsRail } from '@/components/home/PreviousPodsRail';
import {
  SomethingForYouRail,
  openSomethingForYouTarget,
} from '@/components/home/SomethingForYouRail';
import { DEFAULT_HOME_FILTERS, activeFilterCount, type HomeFilters } from '@/utils/home-filters';

/** Scrollable home body (mWeb's HomePage): the search row, stories and category
 * tiles as one cluster, then what is live, nearby, the clubs, and the photo
 * tiles right above Previous pods. */
export function HomeFeed() {
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [filters, setFilters] = useState<HomeFilters>(DEFAULT_HOME_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const { data: brandingData } = useBranding();
  const darkIcons = useCategoryDarkIcons();
  const showAllVibes = brandingData?.branding.home_show_all_vibe_categories ?? false;
  const {
    isLoading,
    hasData,
    categoryChips,
    vibeCategories,
    hasContent,
    clubsWithPods,
    featuredPods,
    ongoingPods,
    previousPods,
    totalPods,
    categoryLabelOf,
    categoryOf,
  } = useHomeFeed(selectedCategoryId, filters, showAllVibes);
  const categoryIconOf = (pod: HomePod) => {
    const category = categoryOf(pod);
    return category ? (darkIcons.of(category.id) ?? category.icon) : null;
  };
  // A chip/filter narrows the rails (the full lists are unfiltered: See-all drops its count).
  const railsFiltered =
    Boolean(selectedCategoryId) || filters.price !== 'ALL' || filters.date !== 'ALL';
  const bottomSpace = useBottomNavSpace();
  const { data: meData } = useMe();
  const { openPod, openClub, openPreviousPods, openHappeningNearby } = useDetailNav();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isHost = meData?.me?.roles?.includes('HOST') ?? false;

  const scrollRef = useHomeScrollTop();
  const sticky = useStickyCategories();

  const isEmpty = hasData && featuredPods.length === 0 && clubsWithPods.length === 0;
  const openFeedPod = (pod: HomePod) => openPod(pod.club_slug, pod.pod_id, pod.id);

  if (isLoading && !hasData) {
    return <HomeSkeleton />;
  }

  return (
    <YStack flex={1}>
      {/* The tab's shared pull-to-refresh reloads stories, ads and the bell too. */}
      <RefreshScrollView
        ref={scrollRef}
        flex={1}
        showsVerticalScrollIndicator={false}
        onScroll={sticky.onScroll}
        scrollEventThrottle={32}
      >
        {/* The airy spacing: 24 gutter (rows pad themselves), 24 in the top cluster, 40 between sections. */}
        <YStack gap={AIRY_SPACE.section} paddingBottom={bottomSpace} testID="home-feed">
          <YStack testID="home-top" gap={AIRY_SPACE.cluster} onLayout={sticky.onTopLayout}>
            <Reveal enter={0}>
              <HomeSearchRow
                filterCount={activeFilterCount(filters, selectedCategoryId)}
                filterDisabled={!hasContent}
                onSearch={() => navigation.navigate('Search')}
                onOpenFilters={() => setFilterOpen(true)}
              />
            </Reveal>
            <HomeAccountRows />
            <Reveal enter={1}>
              <TourAnchor tour="home" anchor="home-categories">
                <HomeVibeChips
                  categories={vibeCategories}
                  selectedId={selectedCategoryId}
                  onSelect={setSelectedCategoryId}
                  allIcon={brandingData?.branding.home_all_vibe_icon_url}
                  darkIcons={darkIcons}
                />
              </TourAnchor>
            </Reveal>
          </YStack>
          <OngoingPodsRail pods={ongoingPods} onOpenPod={openFeedPod} />
          <HappeningNearbySection
            pods={featuredPods}
            totalCount={totalPods}
            filtered={railsFiltered}
            onSeeAll={openHappeningNearby}
            onOpenPod={openFeedPod}
            categoryLabelOf={categoryLabelOf}
            categoryIconOf={categoryIconOf}
          />
          <HomeClubRails
            clubsWithPods={clubsWithPods}
            isEmpty={isEmpty}
            onOpenPod={openFeedPod}
            onOpenClub={(c) => openClub(c.club_id)}
            onSeeAll={() => navigation.navigate('Home', { screen: 'Clubs' })}
            categoryLabelOf={categoryLabelOf}
            categoryIconOf={categoryIconOf}
          />
          <ClubRecommendationRow
            clubs={clubsWithPods.map((entry) => entry.club)}
            onOpenClub={(club) => openClub(club.club_id)}
          />
          <HomePromoCards
            isHost={isHost}
            onCreatePod={() => navigation.navigate('CreatePod')}
            onOpenEarn={() => navigation.navigate('Earn')}
          />
          <Reveal index={5}>
            <PreviousPodsRail
              pods={previousPods}
              filtered={railsFiltered}
              onSeeAll={openPreviousPods}
              onOpenPod={openFeedPod}
            />
          </Reveal>
          {/* No Reveal: an empty wrapper would still take a section's gap. */}
          <SomethingForYouRail onOpen={openSomethingForYouTarget} />
          <Reveal index={7}>
            <YStack paddingHorizontal={AIRY_SPACE.gutter}>
              <AdSlot position="HOME_BOTTOM" variant="banner" />
            </YStack>
          </Reveal>
        </YStack>
      </RefreshScrollView>
      {sticky.pinned ? (
        <StickyCategoryBar
          categories={vibeCategories}
          selectedId={selectedCategoryId}
          onSelect={setSelectedCategoryId}
          allIcon={brandingData?.branding.home_all_vibe_icon_url}
          darkIcons={darkIcons}
        />
      ) : null}
      {isHost ? (
        <CreatePodFab bottom={bottomSpace + 8} onPress={() => navigation.navigate('CreatePod')} />
      ) : null}
      <HomeFilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        categoryChips={categoryChips}
        categoryId={selectedCategoryId}
        onCategory={setSelectedCategoryId}
        filters={filters}
        onChange={setFilters}
        onReset={() => {
          setFilters(DEFAULT_HOME_FILTERS);
          setSelectedCategoryId('');
        }}
      />
    </YStack>
  );
}
