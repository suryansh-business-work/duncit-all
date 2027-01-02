import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Box, Fab, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { spacing } from '@duncit/auth-tokens';
import { PriceFilter, DateFilter, SortBy } from './queries';
import HomeSearchRow from './HomeSearchRow';
import HomeSkeleton from './HomeSkeleton';
import HomeStatusRail from './HomeStatusRail';
import MarketingAskBanner from './MarketingAskBanner';
import VerifyEmailBanner from './VerifyEmailBanner';
import Entrance from '../../components/motion/Entrance';
import HomeNearbySection from './HomeNearbySection';
import HomeClubsSection from './HomeClubsSection';
import HomeVibeChips from './HomeVibeChips';
import StickyCategoryBar from './StickyCategoryBar';
import HomePromoCards from './HomePromoCards';
import OngoingPodsRail from './OngoingPodsRail';
import ClubRecommendationRow from './ClubRecommendationRow';
import PreviousPodsRail from './PreviousPodsRail';
import SomethingForYouRail from './SomethingForYouRail';
import HomeRandomPods from './HomeRandomPods';
import AdSlot from '../../components/ads/AdSlot';
import { LIVE_DOCK_HEIGHT_VAR, LIVE_DOCK_SHIFT } from '../../components/live-roles/dockOffsets';
import { useHomeData } from './useHomeData';
import { AIRY } from '../../components/ui-standard';
import { useCategoryDarkIcons } from '../../hooks/useCategoryDarkIcons';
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
  const tilesRef = useRef<HTMLDivElement>(null);

  const {
    data,
    loading,
    error,
    branding,
    me,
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
    activePods,
    categoryLabelOf,
    categoryOf,
  } = useHomeData({
    superCategorySlug,
    locationId,
    zoneName,
    categoryId,
    priceFilter,
    dateFilter,
    sortBy,
  });

  const darkIcons = useCategoryDarkIcons();
  const categoryIconOf = (pod: any) => {
    const category = categoryOf(pod);
    return category ? (darkIcons.of(category.id) ?? category.icon) : null;
  };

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

  // One page gutter (`spacing.screen`); the rails bleed out of it to the screen
  // edges. The top group (search, stories, tiles) sits 16px apart, sections
  // `spacing.sectionGap` — the same as native.
  return (
    <Stack
      data-testid="home-screen"
      spacing={AIRY.section}
      sx={{ mx: -AIRY.gutter, px: AIRY.gutter, minHeight: '100%' }}
    >
      <Stack spacing={AIRY.title}>
      <Entrance enter={0}>
        <HomeSearchRow
          locationId={locationId}
          zoneName={zoneName}
          disabled={noContent}
          filter={{ open: filtersOpen, onOpenChange: setFiltersOpen, categoryChips, categoryId, setCategoryId, priceFilter, setPriceFilter, dateFilter, setDateFilter, sortBy, setSortBy }}
        />
      </Entrance>
      <HomeStatusRail
        me={me ? { ...me, my_stories: myStories } : me}
        branding={branding}
        followedClubs={followedClubs}
        followedPosts={followedPosts}
        clubStories={clubStories}
        followedUsers={followedUsers}
      />
      {me?.email && me.is_email_verified === false && <VerifyEmailBanner onOpen={() => navigate('/profile?verifyEmail=1')} />}
      <MarketingAskBanner userId={me?.user_id} />
      <Entrance enter={1}>
        <Box ref={tilesRef} data-tour="home-categories">
          <HomeVibeChips
            categories={vibeCategories}
            selectedId={categoryId}
            onSelect={setCategoryId}
            allIcon={branding?.home_all_vibe_icon_url}
            darkIcons={darkIcons}
          />
        </Box>
      </Entrance>
      </Stack>
      <StickyCategoryBar
        anchor={tilesRef}
        categories={vibeCategories}
        selectedId={categoryId}
        onSelect={setCategoryId}
        allIcon={branding?.home_all_vibe_icon_url}
        darkIcons={darkIcons}
      />
      <OngoingPodsRail pods={ongoingPods} />
      <HomeNearbySection
        pods={featuredPods}
        totalCount={totalPods}
        filtered={railsFiltered}
        categoryLabelOf={categoryLabelOf}
        categoryIconOf={categoryIconOf}
      />
      <HomeClubsSection
        clubs={clubs}
        podsByClub={podsByClub}
        hasFeaturedPods={featuredPods.length > 0}
        categoryLabelOf={categoryLabelOf}
        categoryIconOf={categoryIconOf}
      />
      <ClubRecommendationRow clubs={clubs} />
      <HomePromoCards isHost={isHost} />
      <PreviousPodsRail pods={previousPods} filtered={railsFiltered} />
      <SomethingForYouRail />
      <HomeRandomPods pods={activePods} categoryLabelOf={categoryLabelOf} categoryIconOf={categoryIconOf} />
      <AdSlot position="HOME_BOTTOM" variant="banner" />
      {isHost && (
        <Fab
          data-testid="home-create-pod-fab"
          color="primary"
          aria-label={t('mweb.common.createPod')}
          onClick={() => navigate('/create-pod')}
          sx={{
            position: 'fixed',
            // Above the live bar (and the app-install bar) while they are there.
            bottom: `calc(var(--duncit-bottom-nav-overlay-offset, 88px) + var(--duncit-app-banner-offset, 0px) + var(${LIVE_DOCK_HEIGHT_VAR}, 0px) + 16px)`,
            right: spacing.screen,
            zIndex: 5,
            // Slides with the bottom menu as the page is scrolled.
            transform: LIVE_DOCK_SHIFT,
            transition: (theme) => theme.transitions.create('transform', { duration: theme.transitions.duration.short }),
          }}
        >
          <AddIcon />
        </Fab>
      )}
    </Stack>
  );
}
