import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Box, Fab, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { PriceFilter, DateFilter, SortBy } from './queries';
import HomeSearchRow from './HomeSearchRow';
import { useHostCtaImage } from './useHostCtaImage';
import HomeSkeleton from './HomeSkeleton';
import HomeStatusRail from './HomeStatusRail';
import HomeEmptyState from './HomeEmptyState';
import HomeNearbySection from './HomeNearbySection';
import HomeVibeChips from './HomeVibeChips';
import HostCtaBanner from './HostCtaBanner';
import OngoingPodsRail from './OngoingPodsRail';
import ClubRecommendationRow from './ClubRecommendationRow';
import ClubSection from './ClubSection';
import EarnHomeCard from './EarnHomeCard';
import PreviousPodsRail from './PreviousPodsRail';
import SomethingForYouRail from './SomethingForYouRail';
import AdSlot from '../../components/ads/AdSlot';
import { useSavedPodHearts } from '../../hooks/useSavedPodHearts';
import { useHomeData } from './useHomeData';
import { UI } from '../../components/ui-standard';
import { useCategoryLineIcons } from '../../hooks/useCategoryLineIcons';
import { useTranslation } from '../../i18n/useTranslation';

interface HomePageProps {
  superCategorySlug: string;
  locationId: string;
  zoneName: string;
}

export default function HomePage({ superCategorySlug, locationId, zoneName }: Readonly<HomePageProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [categoryId, setCategoryId] = useState<string>('');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortBy>('DATE_ASC');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const {
    data,
    loading,
    error,
    branding,
    me,
    locations,
    isHost,
    clubs,
    featuredPods,
    ongoingPods,
    podsByClub,
    categoryChips,
    vibeCategories,
    followedClubs,
    followedPosts,
    clubStories,
    myStories,
    followedUsers,
    totalPods,
    previousPods,
    hostNameOf,
    categoryLabelOf,
  } = useHomeData({
    superCategorySlug,
    locationId,
    zoneName,
    categoryId,
    priceFilter,
    dateFilter,
    sortBy,
  });

  const saved = useSavedPodHearts();
  const lineIcons = useCategoryLineIcons();
  const hostImage = useHostCtaImage();

  if (categoryId && !categoryChips.some((c: any) => c.id === categoryId)) {
    setCategoryId('');
  }

  if (loading && !data) return <HomeSkeleton />;
  if (error) return <Alert data-testid="home-page-error" severity="error">{error.message}</Alert>;

  // No clubs/pods in this city → nothing to filter or search (`clubs` = clubs with pods here).
  const noContent = (data?.pods?.length ?? 0) === 0 && clubs.length === 0;
  // A chip/filter narrows the rails; the full-list pages are unfiltered, so
  // the See-all cards drop their count + jump-to-index while one is active.
  const railsFiltered = Boolean(categoryId) || priceFilter !== 'ALL' || dateFilter !== 'ALL';
  const savedOf = saved.signedIn ? saved.isSaved : undefined;
  const savingOf = saved.signedIn ? saved.isSaving : undefined;
  const onToggleSave = saved.signedIn ? saved.toggle : undefined;

  // One 16px gutter for the whole page (native's paddingHorizontal: 16); the
  // rails bleed out of it to the screen edges. The top group (search, stories,
  // tiles, the two feature cards) sits 12px apart; sections 20px apart — the
  // design standard's grid, the same as native.
  return (
    <Stack
      data-testid="home-screen"
      spacing={UI.sectionGap}
      // The photo header ends at the tabs, so Home sits one inner gap (12px, the
      // mockup's gap to the search bar) under them: the scroll area's own 16px
      // top padding, less 4px.
      sx={{ mt: UI.innerGap - UI.gutter, mx: { xs: -1.25, sm: -2 }, px: UI.gutter, minHeight: '100%' }}
    >
      <Stack spacing={UI.innerGap}>
      <HomeSearchRow
        locationId={locationId}
        zoneName={zoneName}
        disabled={noContent}
        filter={{ open: filtersOpen, onOpenChange: setFiltersOpen, categoryChips, categoryId, setCategoryId, priceFilter, setPriceFilter, dateFilter, setDateFilter, sortBy, setSortBy }}
      />
      <HomeStatusRail
        me={me ? { ...me, my_stories: myStories } : me}
        branding={branding}
        followedClubs={followedClubs}
        followedPosts={followedPosts}
        clubStories={clubStories}
        followedUsers={followedUsers}
      />
      <Box data-tour="home-categories">
        <HomeVibeChips
          categories={vibeCategories}
          selectedId={categoryId}
          onSelect={setCategoryId}
          allIcon={branding?.home_all_vibe_icon_url}
          lineIcons={lineIcons}
        />
      </Box>
      <HostCtaBanner
        isHost={isHost}
        imageUrl={hostImage}
        onCreatePod={() => navigate('/create-pod')}
        onBecomeHost={() => navigate('/earn')}
      />
      <HomeNearbySection
        placeLabel={[zoneName, locations.find((l: { id: string; location_name?: string }) => l.id === locationId)?.location_name].filter(Boolean).join(', ')}
        pods={featuredPods}
        totalCount={totalPods}
        filtered={railsFiltered}
        categoryLabelOf={categoryLabelOf}
        savedOf={savedOf}
        savingOf={savingOf}
        onToggleSave={onToggleSave}
      />
      </Stack>
      <OngoingPodsRail pods={ongoingPods} hostNameOf={hostNameOf} />
      <ClubRecommendationRow clubs={clubs} locations={locations} />
      {clubs.length === 0 ? (
        <HomeEmptyState />
      ) : (
        <Stack spacing={UI.sectionGap} data-tour="home-clubs">
          {clubs.map((club: any) => (
            <ClubSection
              key={club.id}
              club={club}
              clubPods={podsByClub.get(club.id) ?? []}
              hostNameOf={hostNameOf}
              categoryLabelOf={categoryLabelOf}
              savedOf={savedOf}
              savingOf={savingOf}
              onToggleSave={onToggleSave}
            />
          ))}
        </Stack>
      )}
      <EarnHomeCard onOpen={() => navigate('/earn')} />
      <PreviousPodsRail pods={previousPods} hostNameOf={hostNameOf} filtered={railsFiltered} />
      <SomethingForYouRail />
      <AdSlot position="HOME_BOTTOM" variant="banner" />
      {isHost && (
        <Fab
          data-testid="home-create-pod-fab"
          color="primary"
          aria-label={t('mweb.common.createPod')}
          onClick={() => navigate('/create-pod')}
          sx={{
            position: 'fixed',
            bottom: 'calc(var(--duncit-bottom-nav-overlay-offset, 88px) + 16px)',
            right: 16,
            zIndex: 5,
          }}
        >
          <AddIcon />
        </Fab>
      )}
    </Stack>
  );
}
