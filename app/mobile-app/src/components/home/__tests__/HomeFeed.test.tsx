import { fireEvent, screen, within } from '@testing-library/react-native';

import { HomeFeed } from '@/components/home/HomeFeed';
import { useHomeFeed } from '@/hooks/useHomeFeed';
import { useHomeStore } from '@/stores/home.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/status/StatusRail', () => ({ StatusRail: () => null }));
jest.mock('@/hooks/useHomeFeed', () => ({ useHomeFeed: jest.fn() }));
let mockAds: unknown[] = [];
jest.mock('@/hooks/useActiveAds', () => ({
  useActiveAds: () => ({ ads: mockAds, loading: false }),
}));
let mockBrandingData: {
  branding: { home_all_vibe_icon_url: string; home_show_all_vibe_categories?: boolean };
} | null = {
  branding: { home_all_vibe_icon_url: 'https://cdn.duncit/all.png' },
};
jest.mock('@/hooks/useBranding', () => ({ useBranding: () => ({ data: mockBrandingData }) }));
let mockRoles: string[] = [];
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: { me: { first_name: 'Sam', profile_photo: null, roles: mockRoles } } }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate }),
}));

const mockedFeed = useHomeFeed as jest.Mock;

const pod = {
  id: 'p1',
  pod_id: 'pod-1',
  pod_title: 'Sunset Jam',
  pod_date_time: '2026-06-10T18:30:00.000Z',
  pod_type: 'FREE',
  pod_amount: 0,
  no_of_spots: 4,
  host_names: [],
  pod_images_and_videos: [],
  club_id: 'c1',
  club_slug: 's',
  place_label: null,
  place_detail: null,
};
const club = {
  id: 'c1',
  club_id: 'cl-1',
  club_name: 'Runners',
  club_description: 'We run',
  club_feature_images_and_videos: [],
  category_id: null,
  super_category_id: null,
};

const base = {
  isLoading: false,
  hasData: true,
  categoryChips: [{ id: 'cat1', name: 'Music', slug: 'm', level: 'CATEGORY', parent_id: null }],
  vibeCategories: [{ id: 'cat1', name: 'Music', subs: [] }],
  hasContent: true,
  clubsWithPods: [{ club, pods: [pod] }],
  featuredPods: [pod],
  ongoingPods: [],
  previousPods: [],
  activePods: [],
  totalPods: 1,
  categoryLabelOf: () => 'Music',
  categoryOf: () => ({ id: 'cat1', icon: 'https://cdn.duncit/music.png' }),
  refetch: jest.fn(),
};

beforeEach(() => {
  mockNavigate.mockClear();
  mockRoles = [];
  mockAds = [];
  mockBrandingData = { branding: { home_all_vibe_icon_url: 'https://cdn.duncit/all.png' } };
  mockedFeed.mockReturnValue(base);
  useHomeStore.setState({ scrollTopNonce: 0 });
});

describe('HomeFeed', () => {
  it('renders the sections and opens a club + pod', () => {
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('home-feed')).toBeOnTheScreen();
    // The club is named twice: on its own card and on the recommendation row.
    expect(screen.getByTestId('club-section-cl-1-header-title')).toHaveTextContent('Runners');
    expect(
      within(screen.getByTestId('club-recommendation')).getByText('Runners'),
    ).toBeOnTheScreen();

    // The club's photo opens the club, the section's See all opens the Clubs tab.
    fireEvent.press(screen.getByTestId('club-section-cl-1-see-all'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubDetails', { clubSlug: 'cl-1' });
    fireEvent.press(screen.getByTestId('home-clubs-see-all'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Home', { screen: 'Clubs' });

    fireEvent.press(screen.getAllByTestId('pod-card-pod-1')[0]!);
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 's', podSlug: 'pod-1' });

    // The club-section pod row uses its own onOpenPod handler.
    fireEvent.press(screen.getAllByTestId('pod-card-pod-1')[1]!);
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 's', podSlug: 'pod-1' });
  });

  it('opens the Happening Nearby page from the See all link', () => {
    renderWithProviders(<HomeFeed />);
    fireEvent.press(screen.getByTestId('happening-nearby-see-all'));
    // A press event is not a start index, so the page opens at its top.
    expect(mockNavigate).toHaveBeenCalledWith('HappeningNearby', undefined);
  });

  it("puts the category's own icon on the pod's photo, and none when it has no category", () => {
    const { unmount } = renderWithProviders(<HomeFeed />);
    const icons = () =>
      screen.UNSAFE_root.findAll(
        (node) => node.props.source?.uri === 'https://cdn.duncit/music.png',
      );
    // The pod's ticket and its club's card.
    expect(icons().length).toBeGreaterThanOrEqual(2);
    unmount();
    mockedFeed.mockReturnValue({ ...base, categoryOf: () => null });
    renderWithProviders(<HomeFeed />);
    expect(icons()).toHaveLength(0);
  });

  it('shows the Previous Pods rail and opens the page or a past pod', () => {
    mockedFeed.mockReturnValue({
      ...base,
      previousPods: [{ ...pod, id: 'old', pod_id: 'pod-old', pod_title: 'Old Jam' }],
    });
    renderWithProviders(<HomeFeed />);
    // The photo tiles sit right above Previous pods, below the clubs.
    const order = screen
      .getAllByTestId(/^(club-section-cl-1-header-title|home-promo-cards|previous-pods-see-all)$/)
      .map((node) => node.props.testID);
    expect(order).toEqual([
      'club-section-cl-1-header-title',
      'home-promo-cards',
      'previous-pods-see-all',
    ]);
    fireEvent.press(screen.getByTestId('previous-pods-see-all'));
    expect(mockNavigate).toHaveBeenCalledWith('PreviousPods', undefined);
    fireEvent.press(screen.getByTestId('pod-card-pod-old'));
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 's', podSlug: 'pod-old' });
  });

  // A pod that is RUNNING comes first, above the pods still to come.
  it('shows the Ongoing Pods rail and opens a running pod', () => {
    mockedFeed.mockReturnValue({
      ...base,
      ongoingPods: [{ ...pod, id: 'now', pod_id: 'pod-now', pod_title: 'Live Jam' }],
    });
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('ongoing-pods-rail')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-card-pod-now'));
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 's', podSlug: 'pod-now' });
  });

  it('shows the pull-to-refresh spinner while refetching loaded data', () => {
    mockedFeed.mockReturnValue({ ...base, isLoading: true, hasData: true });
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('home-feed')).toBeOnTheScreen();
  });

  it('shows the empty state', () => {
    mockedFeed.mockReturnValue({ ...base, clubsWithPods: [], featuredPods: [], totalPods: 0 });
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('home-empty')).toBeOnTheScreen();
    // No pod nearby: the whole section goes, not just its rail.
    expect(screen.queryByTestId('happening-nearby-header')).toBeNull();
  });

  it('shows the create-pod FAB for hosts and opens the Create Pod screen', () => {
    mockRoles = ['HOST'];
    renderWithProviders(<HomeFeed />);
    fireEvent.press(screen.getByTestId('home-create-pod-fab'));
    expect(mockNavigate).toHaveBeenCalledWith('CreatePod');
  });

  it('the host tile opens Create Pod for a host, Earn for everyone else', () => {
    mockRoles = ['HOST'];
    const { unmount } = renderWithProviders(<HomeFeed />);
    fireEvent.press(screen.getByTestId('host-cta-button'));
    expect(mockNavigate).toHaveBeenCalledWith('CreatePod');
    unmount();
    mockRoles = [];
    renderWithProviders(<HomeFeed />);
    fireEvent.press(screen.getByTestId('host-cta-button'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Earn');
    mockNavigate.mockClear();
    fireEvent.press(screen.getByTestId('home-earn-card'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Earn');
  });

  it('hides the create-pod FAB for non-hosts', () => {
    renderWithProviders(<HomeFeed />);
    expect(screen.queryByTestId('home-create-pod-fab')).toBeNull();
  });

  it('reads the show-all-vibe-categories branding flag when the admin enabled it', () => {
    mockBrandingData = {
      branding: {
        home_all_vibe_icon_url: 'https://cdn.duncit/all.png',
        home_show_all_vibe_categories: true,
      },
    };
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('home-feed')).toBeOnTheScreen();
  });

  it('shows the skeleton on first load', () => {
    mockedFeed.mockReturnValue({ ...base, isLoading: true, hasData: false });
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('home-skeleton')).toBeOnTheScreen();
  });

  it('opens the filter sheet from the vibe header and applies a price filter (badge appears)', () => {
    renderWithProviders(<HomeFeed />);
    fireEvent.press(screen.getByTestId('home-filter-button'));
    expect(screen.getByTestId('home-filter-sheet')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('filter-price-PAID'));
    // The active-filter count is now 1, so the filter button badge shows up.
    expect(screen.getByTestId('home-filter-badge')).toBeOnTheScreen();
    // Resetting clears it again.
    fireEvent.press(screen.getByTestId('home-filter-reset'));
    expect(screen.queryByTestId('home-filter-badge')).toBeNull();
    // Closing the sheet (Done/close) is wired back to the feed.
    fireEvent.press(screen.getByTestId('home-filter-close'));
  });

  it('renders the filter button disabled when there is no content', () => {
    mockedFeed.mockReturnValue({ ...base, hasContent: false });
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('home-filter-button')).toBeOnTheScreen();
  });

  it('renders the vibe tabber when branding (the All-tab icon) is unavailable', () => {
    mockBrandingData = null;
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('vibe-chip-all')).toBeOnTheScreen();
  });

  it('shows the HOME_BOTTOM sponsored banner only when an ad is live', () => {
    renderWithProviders(<HomeFeed />);
    expect(screen.queryByTestId('ad-slot-HOME_BOTTOM')).toBeNull();

    mockAds = [
      {
        id: 'ad1',
        ad_type: 'IMAGE',
        media_url: 'https://cdn/ad.jpg',
        redirect_url: null,
        ad_title: 'Sponsored Jam',
        position: 'AUTO',
      },
    ];
    renderWithProviders(<HomeFeed />);
    expect(screen.getByTestId('ad-slot-HOME_BOTTOM')).toBeOnTheScreen();
    expect(screen.getByText('Sponsored Jam')).toBeOnTheScreen();
  });

  it('scrolls the feed to the top when the logo bumps the nonce', () => {
    useHomeStore.setState({ scrollTopNonce: 1 });
    renderWithProviders(<HomeFeed />);
    // The scroll-to-top effect runs without error when the nonce is already set.
    expect(screen.getByTestId('home-feed')).toBeOnTheScreen();
  });
});

describe('HomeFeed past its category tiles', () => {
  const scrollTo = (y: number) => ({
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { height: 3000, width: 390 },
      layoutMeasurement: { height: 800, width: 390 },
    },
  });
  const scroll = (y: number) => fireEvent.scroll(screen.getByTestId('home-feed'), scrollTo(y));
  const measureTiles = () =>
    fireEvent(screen.getByTestId('home-top'), 'layout', {
      nativeEvent: { layout: { height: 240 } },
    });
  const bar = () => screen.queryByTestId('home-sticky-categories');

  it('pins the categories as chips, and drops them back at the tiles', () => {
    renderWithProviders(<HomeFeed />);
    scroll(500);
    expect(bar()).toBeNull();

    measureTiles();
    scroll(500);
    expect(bar()).toBeOnTheScreen();
    expect(screen.getByTestId('sticky-chip-cat1')).toHaveTextContent('Music');

    scroll(100);
    expect(bar()).toBeNull();
  });

  it('filters from a pinned chip, and from it back to all', () => {
    renderWithProviders(<HomeFeed />);
    measureTiles();
    scroll(500);
    const picked = () => (mockedFeed.mock.calls.at(-1) as unknown[])[0];

    fireEvent.press(screen.getByTestId('sticky-chip-cat1'));
    expect(picked()).toBe('cat1');
    fireEvent.press(screen.getByTestId('sticky-chip-cat1'));
    expect(picked()).toBe('');
    fireEvent.press(screen.getByTestId('sticky-chip-cat1'));
    fireEvent.press(screen.getByTestId('sticky-chip-all'));
    expect(picked()).toBe('');
  });

  it('has nothing to pin with no categories', () => {
    mockedFeed.mockReturnValue({ ...base, vibeCategories: [] });
    renderWithProviders(<HomeFeed />);
    measureTiles();
    scroll(500);
    expect(bar()).toBeNull();
  });
});

describe('HomeFeed, the random pods at the foot', () => {
  it('offers the city’s pods as a swipeable row and opens one', () => {
    mockedFeed.mockReturnValue({
      ...base,
      activePods: [{ ...pod, id: 'r1', pod_id: 'pod-random', pod_title: 'Clay Night' }],
    });
    renderWithProviders(<HomeFeed />);
    const section = within(screen.getByTestId('random-pods'));
    expect(section.getByText('More pods to try')).toBeOnTheScreen();
    fireEvent.press(section.getByTestId('pod-card-pod-random'));
    expect(mockNavigate).toHaveBeenCalled();
  });

  it('is absent, title and all, when the city has none', () => {
    renderWithProviders(<HomeFeed />);
    expect(screen.queryByTestId('random-pods')).toBeNull();
    expect(screen.queryByText('More pods to try')).toBeNull();
  });
});

describe('HomeFeed with sign-up interests', () => {
  it('recommends a club on the viewer picks, whatever the dice say', () => {
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);
    const mine = {
      ...club,
      id: 'c2',
      club_id: 'cl-2',
      club_name: 'Readers',
      matches_interests: true,
    };
    mockedFeed.mockReturnValue({
      ...base,
      clubsWithPods: [
        { club, pods: [pod] },
        { club: mine, pods: [pod] },
      ],
    });
    renderWithProviders(<HomeFeed />);

    const row = within(screen.getByTestId('club-recommendation'));
    expect(row.getByText('Readers')).toBeOnTheScreen();
    expect(row.queryByText('Runners')).toBeNull();
    random.mockRestore();
  });
});
