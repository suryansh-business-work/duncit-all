import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

import ClubSection from '../ClubSection';
import HomeFeaturedPods from '../HomeFeaturedPods';
import HomeNearbySection from '../HomeNearbySection';
import HomeSkeleton from '../HomeSkeleton';
import HomePromoCards from '../HomePromoCards';
import HomeRoute from '../HomeRoute';
import PodCard from '../PodCard';
import PreviousPodCard from '../PreviousPodCard';
import { fallbackT } from '../../../i18n/fallback';
import { formatDateTime } from '../../../utils/dateFormat';

const h = vi.hoisted(() => ({ waitlisted: false, openPod: vi.fn() }));

vi.mock('../../../components/city-launch', () => ({
  CityLaunchView: (p: { locationId: string }) => <div data-testid="city-launch" data-location={p.locationId} />,
  useWaitlistCity: () => h.waitlisted,
}));
vi.mock('../HomePage', () => ({
  default: (p: { superCategorySlug: string; locationId: string; zoneName: string }) => (
    <div data-testid="home-page" data-slug={p.superCategorySlug} data-location={p.locationId} data-zone={p.zoneName} />
  ),
}));
vi.mock('../../../lib/open-pod', () => ({ openPod: h.openPod }));

const theme = createTheme();
const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
};
const wrap = (ui: ReactNode) =>
  render(
    <MockedProvider mocks={[]}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={ui} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </MockedProvider>
  );

const pod = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  pod_id: 'DUN-1',
  pod_title: 'Sunday Badminton',
  pod_type: 'NATIVE_PAID',
  pod_amount: 250,
  no_of_spots: 8,
  seats_taken: 7,
  pod_images_and_videos: [],
  club_slug: 'club',
  // Far ahead so the card stays UPCOMING whenever the suite runs.
  pod_date_time: '2099-08-23T09:00:00.000Z',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.waitlisted = false;
});

describe('PodCard', () => {
  const spots = () => screen.getByTestId('pod-card-DUN-1-spots').textContent;

  it('says one spot left in the singular', () => {
    wrap(<PodCard pod={pod()} onOpen={vi.fn()} />);
    expect(spots()).toContain(fallbackT('mweb.home.spotsLeftOne'));
    expect(spots()).toContain(fallbackT('mweb.home.joiningNow', { count: 7 }));
  });

  it('says who attended and Completed, in place of who is joining and the spots, once the pod is over', () => {
    const over = pod({ pod_date_time: '2020-01-05T09:00:00.000Z', attendance: { attended_seats: 5 } });
    wrap(<PodCard pod={over} onOpen={vi.fn()} />);
    expect(spots()).toBe(
      `${fallbackT('mweb.home.attendedCount', { count: 5 })} · ${fallbackT('mweb.home.podCompleted')}`
    );
    expect(spots()).not.toContain(fallbackT('mweb.home.joiningNow', { count: 7 }));
    expect(spots()).not.toContain(fallbackT('mweb.home.spotsLeftOne'));
    expect(screen.getByTestId('pod-card-DUN-1')).toHaveAttribute(
      'aria-label',
      expect.stringContaining(fallbackT('mweb.home.podCompleted'))
    );
  });

  it('counts attendance, not bookings: nobody scanned in shows only Completed', () => {
    const over = pod({ pod_date_time: '2020-01-05T09:00:00.000Z', attendance: { attended_seats: 0 } });
    wrap(<PodCard pod={over} onOpen={vi.fn()} />);
    // 7 seats were booked; none was scanned in, so no count is claimed.
    expect(spots()).toBe(fallbackT('mweb.home.podCompleted'));
  });

  it('shows only Completed for an over pod whose query did not ask for attendance', () => {
    wrap(<PodCard pod={pod({ pod_date_time: '2020-01-05T09:00:00.000Z' })} onOpen={vi.fn()} />);
    expect(spots()).toBe(fallbackT('mweb.home.podCompleted'));
  });

  it('is completed once the host-set end has passed, even inside the default four-hour tail', () => {
    const now = Date.now();
    const start = new Date(now - 60 * 60 * 1000).toISOString();
    const end = new Date(now - 30 * 60 * 1000).toISOString();
    const over = pod({ pod_date_time: start, pod_end_date_time: end, attendance: { attended_seats: 2 } });
    wrap(<PodCard pod={over} onOpen={vi.fn()} />);
    expect(spots()).toBe(
      `${fallbackT('mweb.home.attendedCount', { count: 2 })} · ${fallbackT('mweb.home.podCompleted')}`
    );
  });

  it('keeps who is joining and the spots while a started pod is still ongoing, even with scans', () => {
    const start = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    wrap(<PodCard pod={pod({ pod_date_time: start, attendance: { attended_seats: 3 } })} onOpen={vi.fn()} />);
    expect(spots()).toContain(fallbackT('mweb.home.joiningNow', { count: 7 }));
    expect(spots()).toContain(fallbackT('mweb.home.spotsLeftOne'));
    expect(spots()).not.toContain(fallbackT('mweb.home.podCompleted'));
  });

  it('says how many spots are left when there are several', () => {
    wrap(<PodCard pod={pod({ seats_taken: 2 })} onOpen={vi.fn()} />);
    expect(spots()).toContain(fallbackT('mweb.home.spotsLeftMany', { count: 6 }));
  });

  it('shows the plain taken count when the pod is full or has no spot limit, and no joining line when nobody joined', () => {
    const { unmount } = wrap(<PodCard pod={pod({ seats_taken: 8 })} onOpen={vi.fn()} />);
    expect(spots()).toContain('8/8');
    unmount();
    wrap(<PodCard pod={pod({ no_of_spots: 0, seats_taken: 0 })} onOpen={vi.fn()} />);
    expect(spots()).toBe('0');
  });

  it('shows Free for a free pod, and a dash for a pod with no date', () => {
    wrap(<PodCard pod={pod({ pod_type: 'FREE', pod_date_time: null })} onOpen={vi.fn()} />);
    expect(screen.getByTestId('pod-card-DUN-1-price')).toHaveTextContent(fallbackT('mweb.slots.free'));
    expect(screen.getByTestId('pod-card-DUN-1')).toHaveAttribute('aria-label', expect.stringContaining('—'));
  });

  it('carries no save button — saving is on the pod details page', () => {
    wrap(<PodCard pod={pod()} onOpen={vi.fn()} />);
    expect(screen.getAllByRole('button')).toEqual([screen.getByTestId('pod-card-DUN-1')]);
  });

  it('puts the category and its icon on the photo, the date in its block, the time, place and area beside it', () => {
    const at = { place_label: 'Studio 7', place_detail: 'MG Road', locality: ' Gomti Nagar ' };
    const { unmount } = wrap(
      <PodCard pod={pod(at)} categoryLabel="Art" categoryIcon="https://ik.imagekit.io/d/art.png" onOpen={vi.fn()} />,
    );
    const photo = screen.getByTestId('pod-card-DUN-1-photo');
    expect(photo).toHaveTextContent(/^Art$/);
    expect(photo.querySelector('img')).toHaveAttribute('src', 'https://ik.imagekit.io/d/art.png');
    expect(screen.getByTestId('pod-card-DUN-1-date')).toHaveTextContent('23Aug');
    expect(screen.getByTestId('pod-card-DUN-1-when')).toHaveTextContent(/ · Studio 7 - MG Road · Gomti Nagar$/);
    // The whole date is still what a screen reader hears.
    expect(screen.getByTestId('pod-card-DUN-1')).toHaveAttribute(
      'aria-label',
      expect.stringContaining(formatDateTime('2099-08-23T09:00:00.000Z')),
    );
    unmount();
    wrap(<PodCard pod={pod(at)} showPlace={false} onOpen={vi.fn()} />);
    expect(screen.getByTestId('pod-card-DUN-1-when')).not.toHaveTextContent('Studio 7');
  });

  it('makes the last few seats stand out', () => {
    const { unmount } = wrap(<PodCard pod={pod({ seats_taken: 3 })} onOpen={vi.fn()} />);
    expect(screen.getByText(fallbackT('mweb.home.spotsLeftMany', { count: 5 }))).toHaveStyle({ fontWeight: 600 });
    unmount();
    wrap(<PodCard pod={pod({ seats_taken: 2 })} onOpen={vi.fn()} />);
    expect(screen.getByText(fallbackT('mweb.home.spotsLeftMany', { count: 6 }))).not.toHaveStyle({ fontWeight: 600 });
  });

  it('opens with Enter or Space, and ignores other keys', () => {
    const onOpen = vi.fn();
    wrap(<PodCard pod={pod()} onOpen={onOpen} />);
    const card = screen.getByTestId('pod-card-DUN-1');
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    fireEvent.keyDown(card, { key: 'a' });
    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledTimes(3);
  });
});

describe('PreviousPodCard', () => {
  const past = { pod_date_time: '2020-01-05T09:00:00.000Z' };

  it('says the day and who turned up, or that it is completed, and opens the pod', () => {
    const onOpen = vi.fn();
    const { unmount } = wrap(<PreviousPodCard pod={pod({ ...past, attendance: { attended_seats: 5 } })} onOpen={onOpen} />);
    expect(screen.getByText(`05 Jan · ${fallbackT('mweb.home.attendedCount', { count: 5 })}`)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pod-card-DUN-1'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    unmount();
    wrap(<PreviousPodCard pod={pod(past)} onOpen={onOpen} />);
    expect(screen.getByText(`05 Jan · ${fallbackT('mweb.home.podCompleted')}`)).toBeInTheDocument();
  });
});

describe('ClubSection', () => {
  const club = {
    id: 'c1',
    club_id: 'runners',
    club_name: 'Runners',
    locality: 'Gomti Nagar',
    followers_count: 86,
    is_verified: true,
    club_feature_images_and_videos: [{ url: 'run.jpg', type: 'IMAGE' }],
  };
  const pods = [1, 2, 3].map((n) => pod({ id: `p${n}`, pod_id: `DUN-${n}` }));

  it("shows the club's name, area and members over its photo, and only its next two pods", () => {
    wrap(
      <ClubSection club={club} clubPods={pods} categoryLabelOf={() => 'Sports'} categoryIconOf={() => 'https://d/s.png'} />,
    );
    const cover = screen.getByTestId('club-section-runners-see-all');
    expect(cover).toHaveTextContent(`Gomti Nagar · ${fallbackT('mweb.home.membersMany', { count: 86 })}`);
    expect(cover).toHaveTextContent('Sports');
    expect(cover.querySelector('img')).toHaveAttribute('src', 'run.jpg');
    expect(screen.getByTitle(fallbackT('mweb.explore.verifiedClub'))).toBeInTheDocument();
    expect(screen.getByTestId('pod-card-DUN-2')).toBeInTheDocument();
    expect(screen.queryByTestId('pod-card-DUN-3')).toBeNull();
    fireEvent.click(screen.getByTestId('pod-card-DUN-2'));
    expect(h.openPod).toHaveBeenCalledWith(expect.any(Function), pods[1]);
  });

  it('counts the pods it leaves out, and offers no link when it names them all', () => {
    const { unmount } = wrap(<ClubSection club={club} clubPods={pods} />);
    expect(screen.getByTestId('club-section-runners-more')).toHaveTextContent(fallbackT('mweb.home.clubMorePodsOne'));
    unmount();
    const four = wrap(<ClubSection club={club} clubPods={[...pods, pod({ id: 'p4', pod_id: 'DUN-4' })]} />);
    expect(screen.getByTestId('club-section-runners-more')).toHaveTextContent(
      fallbackT('mweb.home.clubMorePodsMany', { count: 2 }),
    );
    four.unmount();
    wrap(<ClubSection club={club} clubPods={pods.slice(0, 2)} />);
    expect(screen.queryByTestId('club-section-runners-more')).toBeNull();
  });

  it.each(['see-all', 'more'])('opens the club from its %s', (part) => {
    wrap(<ClubSection club={club} clubPods={pods} />);
    fireEvent.click(screen.getByTestId(`club-section-runners-${part}`));
    expect(screen.getByTestId('where').textContent).toContain('runners');
  });
});

describe('HomeFeaturedPods see all', () => {
  it('shows nothing without pods, and passes the category pill through', () => {
    const { container, unmount } = wrap(<HomeFeaturedPods pods={[]} totalCount={0} filtered={false} />);
    expect(container.querySelector('[data-testid="home-featured-pods-rail"]')).toBeNull();
    unmount();
    wrap(<HomeFeaturedPods pods={[pod()]} totalCount={1} filtered={false} categoryLabelOf={() => 'Sports'} categoryIconOf={() => 'https://d/s.png'} />);
    expect(screen.getByText('Sports').parentElement?.querySelector('img')).toHaveAttribute('src', 'https://d/s.png');
    expect(screen.queryByTestId('pod-card-save-DUN-1')).toBeNull();
  });

  it('continues on the full page right after the last pod, or with no jump when filtered', () => {
    const { unmount } = wrap(<HomeFeaturedPods pods={[pod()]} totalCount={5} filtered={false} />);
    fireEvent.click(screen.getByTestId('see-all-card'));
    expect(screen.getByTestId('where')).toHaveTextContent('/happening-nearby?from=1');
    unmount();
    wrap(<HomeFeaturedPods pods={[pod()]} totalCount={5} filtered />);
    fireEvent.click(screen.getByTestId('see-all-card'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/happening-nearby$/);
  });
});

describe('HomeNearbySection', () => {
  it('renders nothing, title and map entry included, when no pod is nearby', () => {
    const { container } = wrap(<HomeNearbySection pods={[]} totalCount={0} filtered={false} />);
    expect(container.querySelector('[data-tour="home-pods"]')).toBeNull();
    expect(screen.queryByTestId('happening-nearby-header')).toBeNull();
  });

  it('shows the title over the rail, and the title opens the full list', () => {
    const { container } = wrap(<HomeNearbySection pods={[pod()]} totalCount={1} filtered={false} />);
    expect(container.querySelector('[data-tour="home-pods"]')).not.toBeNull();
    fireEvent.click(screen.getByTestId('happening-nearby-see-all'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/happening-nearby$/);
  });
});

describe('HomePromoCards', () => {
  it('opens the map, and the Earn hub', () => {
    const { unmount } = wrap(<HomePromoCards isHost={false} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('discoverNearby.entryTitle') }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/discover-nearby$/);
    unmount();
    wrap(<HomePromoCards isHost />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('mweb.meta.earn.title') }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/earn$/);
  });

  it('sends a host to Create Pod', () => {
    wrap(<HomePromoCards isHost />);
    fireEvent.click(screen.getByTestId('host-cta-banner-button'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/create-pod$/);
  });

  it('sends everyone else to the Earn hub', () => {
    wrap(<HomePromoCards isHost={false} />);
    fireEvent.click(screen.getByTestId('host-cta-banner-button'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/earn$/);
  });
});

describe('HomeSkeleton', () => {
  it('is one busy region with a name while the first load runs', () => {
    render(<HomeSkeleton />);
    expect(screen.getByRole('progressbar', { name: fallbackT('mweb.a11y.loading') })).toHaveAttribute('aria-busy', 'true');
  });
});

describe('HomeRoute', () => {
  it('shows the home feed for a launched city', () => {
    wrap(<HomeRoute superCategorySlug="sports" locationId="loc1" zoneName="North" />);
    expect(screen.getByTestId('home-page')).toHaveAttribute('data-slug', 'sports');
    expect(screen.getByTestId('home-page')).toHaveAttribute('data-location', 'loc1');
    expect(screen.getByTestId('home-page')).toHaveAttribute('data-zone', 'North');
    expect(screen.queryByTestId('city-launch')).not.toBeInTheDocument();
  });

  it('shows the waitlist in the feed place for a city that has not launched', () => {
    h.waitlisted = true;
    wrap(<HomeRoute superCategorySlug="sports" locationId="loc2" zoneName="" />);
    expect(screen.getByTestId('city-launch')).toHaveAttribute('data-location', 'loc2');
    expect(screen.queryByTestId('home-page')).not.toBeInTheDocument();
  });
});
