import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

const navigateMock = vi.fn();

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});

// Lightweight stubs for the heavy child components so HomePage's own logic is
// what gets exercised. Each stub renders enough to assert on and, where useful,
// exposes an interaction (e.g. vibe onSelect) to drive HomePage state.
vi.mock('../HomeSkeleton', () => ({ default: () => <div>skeleton</div> }));
vi.mock('../HomeStatusRail', () => ({ default: () => <div>status-rail</div> }));
vi.mock('../MarketingAskBanner', () => ({ default: () => null }));
vi.mock('../HomeFeaturedPods', () => ({
  // The nearby total rides into the featured rail (its See-all card owns the
  // count now), and so does whether a chip/filter has narrowed the rails.
  default: ({ pods, totalCount, filtered, categoryIconOf }: any) => (
    <div>
      featured:{pods.length}/{totalCount}:{filtered ? 'filtered' : 'all'}
      <i data-testid="icons">{pods.map((pod: any) => String(categoryIconOf(pod))).join(',')}</i>
    </div>
  ),
}));
vi.mock('../HomeSearch', () => ({
  default: ({ disabled }: any) => <div>search:{disabled ? 'off' : 'on'}</div>,
}));
vi.mock('../ClubSection', () => ({
  default: ({ club }: any) => <div>club:{club.id}</div>,
}));
vi.mock('../OngoingPodsRail', () => ({
  default: ({ pods }: any) => <div>ongoing:{pods.length}</div>,
}));
vi.mock('../PreviousPodsRail', () => ({
  default: ({ pods }: any) => <div>previous:{pods.length}</div>,
}));
vi.mock('../../../components/ads/AdSlot', () => ({ default: () => <div>ad-slot</div> }));
vi.mock('../ClubRecommendationRow', () => ({ default: () => <div>club-recommendation</div> }));
vi.mock('../SomethingForYouRail', () => ({ default: () => <div>something-for-you</div> }));
// The dark-mode category icons are their own query; useCategoryDarkIcons has its own tests.
vi.mock('../../../hooks/useCategoryDarkIcons', () => ({ useCategoryDarkIcons: () => ({ of: (id: string) => (id === 'dark' ? 'dark.png' : undefined), all: () => undefined }) }));
// The host card's picture is its own query too; useHostCtaImage has its own tests.
vi.mock('../useHostCtaImage', () => ({ useHostCtaImage: () => 'https://ik.imagekit.io/d/host.png' }));
vi.mock('../useBrandingImage', () => ({ useDiscoverCardImage: () => undefined }));
vi.mock('../FilterMenu', () => ({
  default: ({ disabled }: any) => <div>filter-menu:{disabled ? 'off' : 'on'}</div>,
}));
vi.mock('../HomeVibeChips', () => ({
  default: ({ onSelect, action }: any) => (
    <div>
      vibe-chips
      <button type="button" onClick={() => onSelect('missing-cat')}>
        select-missing
      </button>
      <button type="button" onClick={() => onSelect('chip-1')}>
        select-chip
      </button>
      {action}
    </div>
  ),
}));

const useHomeDataMock = vi.fn();
vi.mock('../useHomeData', () => ({ useHomeData: (args: any) => useHomeDataMock(args) }));

import HomePage from '../HomePage';

const baseReturn = () => ({
  data: { pods: [{ id: 'p1' }], clubs: [{ id: 'c1' }] },
  loading: false,
  error: undefined,
  branding: { home_all_vibe_icon_url: null, home_all_vibe_icon_layout: null },
  me: { user_id: 'u1' },
  isHost: false,
  clubs: [{ id: 'c1' }],
  featuredPods: [{ id: 'p1' }, { id: 'p2' }],
  podsByClub: new Map([['c1', [{ id: 'p1' }]]]),
  categoryChips: [{ id: 'chip-1' }],
  vibeCategories: [],
  followedClubs: [],
  followedPosts: [],
  myStories: [],
  followedUsers: [],
  totalPods: 3,
  ongoingPods: [{ id: 'og1' }],
  previousPods: [{ id: 'pp1' }],
  activePods: [],
  categoryLabelOf: () => 'Art',
  categoryOf: ({ id }: any) => (id === 'p1' ? { id: 'art', icon: 'art.png' } : null),
});

function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage superCategorySlug="events" locationId="loc1" zoneName="zoneA" />
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    navigateMock.mockClear();
    useHomeDataMock.mockReset();
  });

  it('renders the loading skeleton while loading and no data yet', () => {
    useHomeDataMock.mockReturnValue({ ...baseReturn(), loading: true, data: undefined });
    renderPage();
    expect(screen.getByText('skeleton')).toBeInTheDocument();
  });

  it('renders an error alert when the query errors', () => {
    useHomeDataMock.mockReturnValue({
      ...baseReturn(),
      error: new Error('boom'),
    });
    renderPage();
    expect(screen.getByTestId('home-page-error')).toHaveTextContent('boom');
    expect(screen.queryByTestId('home-screen')).not.toBeInTheDocument();
  });

  it('renders the populated feed with clubs and hands the nearby total to the featured rail', () => {
    useHomeDataMock.mockReturnValue(baseReturn());
    renderPage();
    expect(screen.getByText('Happening nearby')).toBeInTheDocument();
    expect(screen.getByText('club:c1')).toBeInTheDocument();
    expect(screen.getByText(/^featured:2\/3:all/)).toBeInTheDocument();
    expect(screen.getByText('club-recommendation')).toBeInTheDocument();
    expect(screen.getByText('something-for-you')).toBeInTheDocument();
    expect(screen.getByText('ongoing:1')).toBeInTheDocument();
    expect(screen.getByText('previous:1')).toBeInTheDocument();
    expect(screen.getByText('ad-slot')).toBeInTheDocument();
    // content present => search + filter enabled
    expect(screen.getByText('search:on')).toBeInTheDocument();
    expect(screen.getByText('filter-menu:on')).toBeInTheDocument();
    // A pod's category brings its own icon; a pod without one brings none.
    expect(screen.getByTestId('icons')).toHaveTextContent('art.png,null');
    // What is live now comes first, above the pods still to come.
    expect(screen.getByText('ongoing:1').compareDocumentPosition(screen.getByTestId('icons')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The photo tiles sit right above Previous pods, below the clubs.
    const promo = screen.getByTestId('home-promo-cards');
    expect(screen.getByText('club:c1').compareDocumentPosition(promo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(promo.compareDocumentPosition(screen.getByText('previous:1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('tells the rails they are filtered once a vibe is picked', () => {
    // The full-list pages are unfiltered, so a filtered rail must drop its count.
    useHomeDataMock.mockReturnValue(baseReturn());
    renderPage();
    fireEvent.click(screen.getByText('select-chip'));
    expect(screen.getByText(/^featured:2\/3:filtered/)).toBeInTheDocument();
    expect(useHomeDataMock).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: 'chip-1' }));
  });

  it('does not call the feed empty while Happening Nearby has pods but no club does', () => {
    // As native: the club rail just leaves, the empty line stays for an empty feed.
    useHomeDataMock.mockReturnValue({ ...baseReturn(), clubs: [] });
    renderPage();
    expect(screen.queryByTestId('home-empty')).not.toBeInTheDocument();
    expect(screen.queryByTestId('home-clubs')).not.toBeInTheDocument();
    expect(screen.getByText(/^featured:2/)).toBeInTheDocument();
  });

  it('shows the empty-clubs info alert and disables search/filter when no content', () => {
    useHomeDataMock.mockReturnValue({
      ...baseReturn(),
      data: { pods: [], clubs: [] },
      clubs: [],
      featuredPods: [],
      totalPods: 0,
    });
    renderPage();
    expect(screen.getByTestId('home-empty')).toHaveTextContent(/No pods here yet/);
    expect(screen.queryByText(/^club:/)).not.toBeInTheDocument();
    expect(screen.getByText('search:off')).toBeInTheDocument();
    expect(screen.getByText('filter-menu:off')).toBeInTheDocument();
  });

  it('navigates to happening-nearby via the header and See all button', () => {
    useHomeDataMock.mockReturnValue(baseReturn());
    renderPage();
    // The title is a plain heading; See all is the one control that opens the list.
    fireEvent.click(screen.getByText('Happening nearby'));
    expect(navigateMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('happening-nearby-see-all'));
    expect(navigateMock).toHaveBeenCalledWith('/happening-nearby');
    fireEvent.click(screen.getByTestId('home-clubs-see-all'));
    expect(navigateMock).toHaveBeenLastCalledWith('/clubs');
  });

  it('invites a non-host into the become-a-host flow, with no Create pod FAB', () => {
    useHomeDataMock.mockReturnValue(baseReturn());
    renderPage();
    expect(screen.queryByTestId('home-create-pod-fab')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Become a host' }));
    expect(navigateMock).toHaveBeenCalledWith('/earn');
  });

  it('shows the Create pod FAB for hosts and navigates to create-pod', () => {
    useHomeDataMock.mockReturnValue({ ...baseReturn(), isHost: true });
    renderPage();
    const fab = screen.getByRole('button', { name: 'Create pod' });
    fireEvent.click(fab);
    expect(navigateMock).toHaveBeenCalledWith('/create-pod');

    navigateMock.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Host your own pod' }));
    expect(navigateMock).toHaveBeenCalledWith('/create-pod');
  });

  it('opens Earn from the earn card', () => {
    useHomeDataMock.mockReturnValue(baseReturn());
    renderPage();
    fireEvent.click(screen.getByTestId('home-earn-card'));
    expect(navigateMock).toHaveBeenCalledWith('/earn');
  });

  it.each([
    ['an unverified email', { email: 'a@x.com', is_email_verified: false }, true],
    ['a verified email', { email: 'a@x.com', is_email_verified: true }, false],
    ['no email at all', { email: '', is_email_verified: false }, false],
  ])('asks to verify only for %s', (_case, account, asked) => {
    useHomeDataMock.mockReturnValue({ ...baseReturn(), me: { user_id: 'u1', ...account } });
    renderPage();
    const banner = screen.queryByTestId('verify-email-banner');
    expect(banner !== null).toBe(asked);
    if (banner) {
      fireEvent.click(banner);
      expect(navigateMock).toHaveBeenCalledWith('/profile?verifyEmail=1');
    }
  });

  it('uses the dark icon of a category that has one', () => {
    useHomeDataMock.mockReturnValue({ ...baseReturn(), categoryOf: () => ({ id: 'dark', icon: 'light.png' }) });
    renderPage();
    expect(screen.getByTestId('icons')).toHaveTextContent('dark.png,dark.png');
  });

  it('resets an out-of-range selected category during render', () => {
    useHomeDataMock.mockReturnValue(baseReturn());
    renderPage();
    // Select a category id that is not present in categoryChips -> HomePage's
    // guard clears it back to '' on the next render (no crash, still rendered).
    fireEvent.click(screen.getByText('select-missing'));
    expect(screen.getByText('Happening nearby')).toBeInTheDocument();
    expect(useHomeDataMock).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: '' }));
    expect(screen.getByText(/^featured:2\/3:all/)).toBeInTheDocument();
  });
});
