import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.fn();
let params: Record<string, string | undefined> = { venueId: 'v1' };
vi.mock('react-router', async (importOriginal) => ({
  // Spread, not replace: a factory mock IS the module, so every export it does
  // not name arrives as undefined — which is how useSearchParams became 'No
  // export is defined on the mock' the day a shared component started paging
  // through the URL.
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
  useParams: () => params,
}));

// Stub the pods section so it doesn't fire its own GraphQL query / pricing hook.
vi.mock('../venues-page/VenuePodsSection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../venues-page/VenuePodsSection')>()),
  default: ({ venueId, venueName }: { venueId: string; venueName?: string }) => (
    <div data-testid="venue-pods-stub">
      pods-{venueId}|{venueName ?? 'no-name'}
    </div>
  ),
}));
// The Duncit rating card runs its own query and has its own suite; here it only has to be handed the venue.
vi.mock('../VenueDetailsPage/VenueDuncitRatingCard', () => ({
  default: ({ venueId }: { venueId: string }) => <div data-testid="duncit-rating-stub">rating-{venueId}</div>,
}));
// And the reels row, which runs its own pods query.
vi.mock('../../components/public-page/PublicReelsSection', () => ({ default: () => null }));
// The menu, its cart and its running orders have their own suites.
vi.mock('../VenueDetailsPage/food/VenueFoodTabs', () => ({
  default: () => <div data-testid="venue-food-tabs-stub">menu</div>,
}));
vi.mock('../VenueDetailsPage/food/FoodRunningOrders', () => ({ default: () => null }));
vi.mock('../../hooks/usePricing', () => ({ usePricing: () => ({ currency: '₹' }) }));
// Who is looking: a guest unless a test signs somebody in.
const viewer = vi.hoisted(() => ({ me: undefined as { user_id: string } | undefined }));
vi.mock('../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: viewer.me }) }));

import VenueDetailsPage from '../VenueDetailsPage';

// The page's own document: MockedProvider matches on the printed query AST, so
// a copy drifts the day the selection grows (as it did with location_id).
import { PUBLIC_VENUE } from '../VenueDetailsPage/queries';
import { writeFoodCart } from '../VenueDetailsPage/food/foodStorage';

const baseVenue = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  owner_user_id: 'owner-1',
  venue_name: 'Grand Hall',
  venue_type: 'Banquet',
  capacity: 300,
  description: 'A lovely spot',
  // No Location row, so the location-mismatch lookup stays skipped.
  location_id: null,
  amenities: ['WiFi', 'Parking', 'AC'],
  facilities: ['Stage'],
  security: ['CCTV'],
  cover_image_url: 'https://img/cover.jpg',
  gallery: ['https://img/g1.jpg', 'https://img/g2.jpg'],
  // Uploaded clips and YouTube links; none by default.
  videos: [],
  address_line1: 'Line 1',
  address_line2: 'Line 2',
  city: 'Pune',
  state: 'MH',
  locality: 'Baner',
  postal_code: '411045',
  country: 'India',
  lat: 18.5,
  lng: 73.8,
  tags: ['premium'],
  // No menu: the page keeps the layout it had before venues could serve food.
  offers_food: false,
  food_menu: [],
  food_licences: null,
  food_ordering: { enabled: false, discount_pct: 0, tax_mode: 'INCLUSIVE', gst_pct: 5 },
  ...over,
});

// publicVenue answers null for an unknown, unapproved or inactive venue.
const venueMock = (venue: unknown, venueId = 'v1') => ({
  request: { query: PUBLIC_VENUE, variables: { venueId } },
  result: { data: { publicVenue: venue } },
});

const setup = (mocks: unknown[], ui: ReactElement, url = '/venue/v1') =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>
    </MockedProvider>,
  );

afterEach(() => {
  vi.clearAllMocks();
  params = { venueId: 'v1' };
  viewer.me = undefined;
});

describe('VenueDetailsPage', () => {
  it('shows the loading spinner before data resolves', () => {
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders the populated venue detail with images, chips, sections and pods', async () => {
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    // the name is both the page header (h1) and the hero title (h2)
    expect(await screen.findByRole('heading', { name: 'Grand Hall', level: 2 })).toBeInTheDocument();
    // type + capacity + tag chips
    expect(screen.getByText('Banquet')).toBeInTheDocument();
    expect(screen.getByText('Up to 300 people')).toBeInTheDocument();
    expect(screen.getByText('premium')).toBeInTheDocument();
    // description
    expect(screen.getByText('A lovely spot')).toBeInTheDocument();
    // address joined
    expect(
      screen.getByText('Line 1, Line 2, Baner, Pune, MH, 411045, India'),
    ).toBeInTheDocument();
    // a short grid first, the three full groups behind "Show all"
    expect(screen.getByText('WiFi')).toBeInTheDocument();
    expect(screen.queryByText('CCTV')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all 5' }));
    expect(screen.getByText('Amenities')).toBeInTheDocument();
    expect(screen.getByText('Facilities')).toBeInTheDocument();
    expect(screen.getByText('Venue Security')).toBeInTheDocument();
    // extra gallery images section ( >1 image )
    expect(screen.getByText('Images')).toBeInTheDocument();
    // pods stub — given the venue's name, so "nothing coming up" can offer "Request an event"
    expect(screen.getByTestId('venue-pods-stub')).toHaveTextContent('pods-v1|Grand Hall');
    // the Duncit rating card, for this venue
    expect(screen.getByTestId('duncit-rating-stub')).toHaveTextContent('rating-v1');
    // no videos → no Videos section
    expect(screen.queryByTestId('venue-videos-header')).not.toBeInTheDocument();
    // cover image present
    const cover = screen.getAllByRole('img')[0] as HTMLImageElement;
    expect(cover.src).toContain('cover.jpg');
  });

  it('navigates back when Back is clicked', async () => {
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Back/i }));
    expect(navigate).toHaveBeenCalledWith(-1);
  });

  it('copies the link and shows a success snackbar', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Copy link/i }));
    expect(await screen.findByText('Venue link copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalled();
  });

  it('shows an unavailable snackbar when clipboard write fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('nope')) },
      configurable: true,
    });
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Copy link/i }));
    expect(await screen.findByText('Copy is unavailable in this browser')).toBeInTheDocument();
  });

  it('renders the name fallback block when there is no image', async () => {
    setup(
      [venueMock(baseVenue({ cover_image_url: null, gallery: [] }))],
      <VenueDetailsPage />,
    );
    // the hero falls back to the storefront mark instead of a cover image
    expect(await screen.findByRole('heading', { name: 'Grand Hall', level: 2 })).toBeInTheDocument();
    expect(screen.queryByTestId('venue-cover-image')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    // no Images section with a single/zero image
    expect(screen.queryByText('Images')).not.toBeInTheDocument();
  });

  it('plays the venue’s videos under its photos, even with no gallery to show', async () => {
    setup(
      [
        venueMock(
          baseVenue({
            gallery: [],
            videos: ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', '  ', 'https://cdn.test/clip.mp4'],
          }),
        ),
      ],
      <VenueDetailsPage />,
    );
    expect(await screen.findByTestId('venue-videos-header')).toHaveTextContent('Videos');
    expect(screen.queryByText('Images')).not.toBeInTheDocument();
    // The blank entry is dropped; the two real ones play, titled by position and venue.
    expect(screen.getByTitle('Video 1 of Grand Hall').tagName).toBe('IFRAME');
    expect(screen.getByTestId('venue-video-1').tagName).toBe('VIDEO');
    expect(screen.queryByTestId('venue-video-2')).not.toBeInTheDocument();
  });

  it('renders the not-found state when the venue is not public', async () => {
    params = { venueId: 'does-not-exist' };
    setup([venueMock(null, 'does-not-exist')], <VenueDetailsPage />);
    expect(await screen.findByText('Venue not found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(navigate).toHaveBeenCalledWith(-1);
  });

  it('renders the load-failed state on query error, not not-found', async () => {
    setup(
      [{ request: { query: PUBLIC_VENUE, variables: { venueId: 'v1' } }, error: new Error('boom') }],
      <VenueDetailsPage />,
    );
    expect(await screen.findByTestId('venue-details-load-failed')).toBeInTheDocument();
    expect(screen.queryByText('Venue not found')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('venue-details-header-back'));
    expect(navigate).toHaveBeenCalledWith(-1);
  });

  it('omits optional sections when the venue has no extras', async () => {
    setup(
      [
        venueMock(
          baseVenue({
            description: null,
            amenities: [],
            facilities: null,
            security: null,
            tags: null,
            gallery: null,
          }),
        ),
      ],
      <VenueDetailsPage />,
    );
    await screen.findByRole('heading', { name: 'Grand Hall', level: 2 });
    await waitFor(() => expect(screen.queryByTestId('venue-offers')).not.toBeInTheDocument());
    expect(screen.queryByText('A lovely spot')).not.toBeInTheDocument();
    expect(screen.queryByText('Images')).not.toBeInTheDocument();
  });
});

describe('VenueDetailsPage — a venue that serves food', () => {
  const dish = (id: string, over: Record<string, unknown> = {}) => ({
    __typename: 'VenueFoodItem',
    id,
    name: `Dish ${id}`,
    description: '',
    category: 'Drinks',
    price: 100,
    original_price: null,
    saving_display: 'PERCENT',
    images: id === 'b' ? [] : [`https://img/${id}.jpg`],
    videos: [],
    diet: 'VEG',
    spice_level: 'NONE',
    is_available: id !== 'off',
    ...over,
  });
  const served = () => baseVenue({ offers_food: true, food_menu: [dish('a'), dish('b'), dish('off')] });

  beforeEach(() => localStorage.clear());

  const renderServed = async (url = '/venue/v1') => {
    setup([venueMock(served())], <VenueDetailsPage />, url);
    await screen.findByTestId('venue-details-body');
  };

  it.each(['venue-order-food', 'venue-food-preview-a'])('opens the full menu from %s', async (control) => {
    await renderServed();
    expect(screen.getByTestId('venue-food-preview-b')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-food-preview-off')).not.toBeInTheDocument();
    expect(screen.queryByTestId('venue-food-tabs-stub')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId(control));
    expect(screen.getByTestId('venue-food-tabs-stub')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-food-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('venue-bottom-bar')).not.toBeInTheDocument();
  });

  it('brings the opened menu into view', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true });
    try {
      await renderServed();
      fireEvent.click(screen.getByTestId('venue-order-food'));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('opens it from the "Full menu" link too', async () => {
    await renderServed();
    fireEvent.click(screen.getByRole('button', { name: /Full menu/ }));
    expect(screen.getByTestId('venue-food-tabs-stub')).toBeInTheDocument();
  });

  it.each(['/venue/v1?table=T4', '/venue/v1?qr=tok', '/venue/v1?selectedtab=events'])(
    'goes straight to the menu for %s',
    async (url) => {
      await renderServed(url);
      expect(screen.getByTestId('venue-food-tabs-stub')).toBeInTheDocument();
      expect(screen.queryByTestId('venue-bottom-bar')).not.toBeInTheDocument();
    },
  );

  it('goes straight to the menu for a cart already started', async () => {
    writeFoodCart('v1', { a: 2 });
    await renderServed();
    expect(screen.getByTestId('venue-food-tabs-stub')).toBeInTheDocument();
  });
});

describe('VenueDetailsPage — the owner on their own venue page', () => {
  it('opens the page (never "not found"), says it is theirs, and offers no "Request an event"', async () => {
    viewer.me = { user_id: 'owner-1' };
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    expect(await screen.findByRole('heading', { name: 'Grand Hall', level: 2 })).toBeInTheDocument();
    expect(screen.queryByText('Venue not found')).not.toBeInTheDocument();
    expect(screen.getByTestId('own-public-page-notice')).toHaveTextContent('This is your page');
    expect(screen.getByTestId('own-public-page-notice')).toHaveTextContent('you cannot order from your own venue');
    expect(screen.getByTestId('venue-pods-stub')).toHaveTextContent('pods-v1|no-name');
  });

  it('shows a signed-in visitor no owner note and keeps the request card', async () => {
    viewer.me = { user_id: 'someone-else' };
    setup([venueMock(baseVenue())], <VenueDetailsPage />);
    await screen.findByRole('heading', { name: 'Grand Hall', level: 2 });
    expect(screen.queryByTestId('own-public-page-notice')).not.toBeInTheDocument();
    expect(screen.getByTestId('venue-pods-stub')).toHaveTextContent('pods-v1|Grand Hall');
  });
});
