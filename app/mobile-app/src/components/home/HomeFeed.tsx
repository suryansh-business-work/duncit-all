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
import { useBrandingAppearance } from '@/hooks/useBrandingAppearance';
import { useCategoryLineIcons } from '@/hooks/useCategoryLineIcons';
import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import { useDetailNav } from '@/hooks/useDetailNav';
import { useHomeFeed, type HomePod } from '@/hooks/useHomeFeed';
import { useHomeScrollTop } from '@/hooks/useHomeScrollTop';
import { TourAnchor } from '@/tours/TourAnchor';
import { useMe } from '@/hooks/useMe';
import { AdSlot } from '@/components/ads/AdSlot';
import { ClubRecommendationRow } from '@/components/home/ClubRecommendationRow';
import { CreatePodFab } from '@/components/home/CreatePodFab';
import { EarnHomeCard } from '@/components/home/EarnHomeCard';
import { HappeningNearbySection } from '@/components/home/HappeningNearbySection';
import { HomeClubRails } from '@/components/home/HomeClubRails';
import { HomeAccountRows } from '@/components/home/HomeAccountRows';
import { HomeFilterSheet } from '@/components/home/HomeFilterSheet';
import { HomePromoCards } from '@/components/home/HomePromoCards';
import { UI_SPACE } from '@/components/ui-standard';
import { HomeSearchRow } from '@/components/home/HomeSearchRow';
import { HomeVibeChips } from '@/components/home/HomeVibeChips';
import { OngoingPodsRail } from '@/components/home/OngoingPodsRail';
import { PreviousPodsRail } from '@/components/home/PreviousPodsRail';
import {
  SomethingForYouRail,
  openSomethingForYouTarget,
} from '@/components/home/SomethingForYouRail';
import { useSavedPodHearts } from '@/hooks/useSavedPodHearts';
import { DEFAULT_HOME_FILTERS, activeFilterCount, type HomeFilters } from '@/utils/home-filters';

/** Scrollable home body (mWeb's HomePage): the search row, stories, category
 * tiles and the two feature cards as one cluster, then the pod sections. */
export function HomeFeed() {
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [filters, setFilters] = useState<HomeFilters>(DEFAULT_HOME_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const { data: brandingData } = useBranding();
  const appearance = useBrandingAppearance();
  const lineIcons = useCategoryLineIcons();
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
  } = useHomeFeed(selectedCategoryId, filters, showAllVibes);
  // A chip/filter narrows the rails (the full lists are unfiltered: See-all drops its count).
  const railsFiltered =
    Boolean(selectedCategoryId) || filters.price !== 'ALL' || filters.date !== 'ALL';
  const bottomSpace = useBottomNavSpace();
  const { data: meData } = useMe();
  const saved = useSavedPodHearts();
  const savedOf = saved.signedIn ? saved.isSaved : undefined;
  const savingOf = saved.signedIn ? saved.isSaving : undefined;
  const onToggleSave = saved.signedIn ? saved.toggle : undefined;
  const { openPod, openClub, openPreviousPods, openHappeningNearby } = useDetailNav();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isHost = meData?.me?.roles?.includes('HOST') ?? false;

  const scrollRef = useHomeScrollTop();
  const onFeedScroll = useClickstreamScroll('home-feed');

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
        onScroll={onFeedScroll}
        scrollEventThrottle={120}
      >
        {/* The Home standard: 16px gutter (rows pad themselves), 12px in a cluster, 20px between sections; the
            tabs above already end 12px over the search bar. */}
        <YStack gap={UI_SPACE.section} paddingBottom={bottomSpace} testID="home-feed">
          <YStack gap={UI_SPACE.cluster}>
            <Reveal index={0}>
              <HomeSearchRow
                filterCount={activeFilterCount(filters, selectedCategoryId)}
                filterDisabled={!hasContent}
                onSearch={() => navigation.navigate('Search')}
                onOpenFilters={() => setFilterOpen(true)}
              />
            </Reveal>
            <HomeAccountRows />
            <Reveal index={1}>
              <TourAnchor tour="home" anchor="home-categories">
                <HomeVibeChips
                  categories={vibeCategories}
                  selectedId={selectedCategoryId}
                  onSelect={setSelectedCategoryId}
                  allIcon={brandingData?.branding.home_all_vibe_icon_url}
                  lineIcons={lineIcons}
                />
              </TourAnchor>
            </Reveal>
            <HomePromoCards
              isHost={isHost}
              hostImageUrl={appearance?.home_host_cta_image_url}
              onCreatePod={() => navigation.navigate('CreatePod')}
              onBecomeHost={() => navigation.navigate('Earn')}
            />
          </YStack>
          <HappeningNearbySection
            pods={featuredPods}
            totalCount={totalPods}
            filtered={railsFiltered}
            onSeeAll={openHappeningNearby}
            onOpenPod={openFeedPod}
            categoryLabelOf={categoryLabelOf}
            savedOf={savedOf}
            savingOf={savingOf}
            onToggleSave={onToggleSave}
          />
          <OngoingPodsRail pods={ongoingPods} onOpenPod={openFeedPod} />
          <ClubRecommendationRow
            clubs={clubsWithPods.map((entry) => entry.club)}
            onOpenClub={(club) => openClub(club.club_id)}
          />
          <HomeClubRails
            clubsWithPods={clubsWithPods}
            isEmpty={isEmpty}
            onOpenPod={openFeedPod}
            onOpenClub={(c) => openClub(c.club_id)}
            categoryLabelOf={categoryLabelOf}
            savedOf={savedOf}
            savingOf={savingOf}
            onToggleSave={onToggleSave}
          />
          <EarnHomeCard onOpen={() => navigation.navigate('Earn')} />
          <Reveal index={5}>
            <PreviousPodsRail
              pods={previousPods}
              filtered={railsFiltered}
              onSeeAll={openPreviousPods}
              onOpenPod={openFeedPod}
            />
          </Reveal>
          {/* No Reveal: an empty wrapper would still take a 24px gap. */}
          <SomethingForYouRail onOpen={openSomethingForYouTarget} />
          <Reveal index={7}>
            <YStack paddingHorizontal={16}>
              <AdSlot position="HOME_BOTTOM" variant="banner" />
            </YStack>
          </Reveal>
        </YStack>
      </RefreshScrollView>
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
