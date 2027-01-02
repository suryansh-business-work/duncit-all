import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.fn();
vi.mock('react-router', async (importOriginal) => ({
  // Spread, not replace: a factory mock IS the module, so every export it does
  // not name arrives as undefined — which is how useSearchParams became 'No
  // export is defined on the mock' the day a shared component started paging
  // through the URL.
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));

// The host terms line formats money with the finance symbol; pin it here.
vi.mock('../../../hooks/usePricing', () => ({ usePricing: () => ({ currency: '₹' }) }));

import VenuesPage, { VENUES_EXPLORE } from '../index';
import { VENUE_HOST_TERMS } from '../../../hooks/useVenueHostTerms';
import { ACTIVE_ADS } from '../../../components/ads/useActiveAds';
// The categories query is not exported; reference it through the component's fired op.

const venue = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  venue_name: `Venue ${id}`,
  venue_type: 'Cafe',
  capacity: 40,
  cover_image_url: null,
  gallery: [],
  city: 'Pune',
  state: null,
  locality: 'Baner',
  amenities: ['Parking'],
  pod_count: 3,
  ...over,
});

const fiveVenues = ['1', '2', '3', '4', '5'].map((i) => venue(i));

// Categories query document is internal; capture the request shape by matching
// on the fired query via MockedProvider's structural match using the same gql.
import { gql } from '@apollo/client';
const SUPER_CATEGORIES = gql`
  query VenuesSuperCategories {
    superCategories: categories(filter: { level: SUPER }) {
      id
      slug
    }
  }
`;

const catMock = (categories: unknown[]) => ({
  request: { query: SUPER_CATEGORIES },
  result: { data: { superCategories: categories } },
});

const adMock = (ads: unknown[]) => ({
  request: { query: ACTIVE_ADS, variables: { position: 'VENUE_LIST' } },
  result: { data: { activeAds: ads } },
});

const venuesMock = (
  vars: { location_id: string | null; search: string | null; super_category_id: string | null },
  venues: unknown[],
) => ({
  request: { query: VENUES_EXPLORE, variables: vars },
  result: { data: { publicVenues: venues } },
});

const baseVars = { location_id: 'loc-1', search: null, super_category_id: null };

const setup = (mocks: unknown[], ui: ReactElement) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      {ui}
    </MockedProvider>,
  );

afterEach(() => {
  vi.clearAllMocks();
});

describe('VenuesPage', () => {
  it('heads the list with the shared city and the count, and drops the city when they differ', async () => {
    setup(
      [catMock([]), adMock([]), venuesMock(baseVars, [venue('1'), venue('2')])],
      <VenuesPage locationId="loc-1" />,
    );
    expect(await screen.findByRole('heading', { name: 'Venues in Pune' })).toBeInTheDocument();
    expect(screen.getByText('2 venues')).toBeInTheDocument();
  });

  it('heads a mixed list with just Venues', async () => {
    setup(
      [catMock([]), adMock([]), venuesMock(baseVars, [venue('1'), venue('2', { city: 'Mumbai' })])],
      <VenuesPage locationId="loc-1" />,
    );
    expect(await screen.findByRole('heading', { level: 2, name: 'Venues' })).toBeInTheDocument();
  });

  it('renders venue cards and interleaves an ad', async () => {
    setup(
      [
        catMock([{ id: 'c1', slug: 'food' }]),
        adMock([{ id: 'ad-1', ad_type: 'IMAGE', media_url: 'x', redirect_url: null, ad_title: 'Buy', position: 'VENUE_LIST' }]),
        venuesMock(baseVars, fiveVenues),
      ],
      <VenuesPage locationId="loc-1" />,
    );

    expect(await screen.findByText('Venue 1')).toBeInTheDocument();
    expect(screen.getByText('Venue 5')).toBeInTheDocument();
    // interleaved ad (5 venues, every 4 => one ad card)
    expect(await screen.findByTestId('ad-card')).toBeInTheDocument();
    // venue meta rendered
    expect(screen.getAllByText('Up to 40').length).toBeGreaterThan(0);
  });

  it('lays the cards out in a grid whose sponsored banner spans the whole row', async () => {
    setup(
      [
        catMock([]),
        adMock([{ id: 'ad-1', ad_type: 'IMAGE', media_url: 'x', redirect_url: null, ad_title: 'Buy', position: 'VENUE_LIST' }]),
        venuesMock(baseVars, fiveVenues),
      ],
      <VenuesPage locationId="loc-1" />,
    );
    const ad = await screen.findByTestId('ad-card');
    const grid = screen.getByTestId('venues-grid');
    expect(getComputedStyle(grid).display).toBe('grid');
    // Every card and the banner are cells of the one grid.
    expect(grid).toContainElement(screen.getByTestId('venue-card-1'));
    expect(grid).toContainElement(ad);
    const adCell = ad.parentElement as HTMLElement;
    expect(adCell.parentElement).toBe(grid);
    expect(getComputedStyle(adCell).gridColumn.replaceAll(/\s/g, '')).toBe('1/-1');
    // The page is no longer held to a phone-width column on a wide screen.
    expect(getComputedStyle(screen.getByTestId('venues-page')).maxWidth).not.toBe('720px');
  });

  it('navigates to the venue detail on card tap', async () => {
    setup(
      [catMock([]), adMock([]), venuesMock(baseVars, [venue('9')])],
      <VenuesPage locationId="loc-1" />,
    );
    const card = await screen.findByTestId('venue-card-9');
    fireEvent.click(card);
    expect(navigate).toHaveBeenCalledWith('/venue/9');
  });

  it('shows the empty-state message when no venues match', async () => {
    setup(
      [catMock([]), adMock([]), venuesMock(baseVars, [])],
      <VenuesPage locationId="loc-1" />,
    );
    expect(
      await screen.findByText(/No venues found here yet/),
    ).toBeInTheDocument();
  });

  it('shows the error message when the query fails', async () => {
    setup(
      [
        catMock([]),
        adMock([]),
        { request: { query: VENUES_EXPLORE, variables: baseVars }, error: new Error('boom') },
      ],
      <VenuesPage locationId="loc-1" />,
    );
    expect(await screen.findByText(/Could not load venues/)).toBeInTheDocument();
  });

  it('filters by the super-category whose slug the header selected', async () => {
    const categories = [
      { id: 'c1', slug: 'food' },
      { id: 'c2', slug: 'sports' },
    ];
    setup(
      [
        catMock(categories),
        adMock([]),
        venuesMock(baseVars, [venue('1')]),
        venuesMock({ ...baseVars, super_category_id: 'c2' }, [venue('2')]),
      ],
      <VenuesPage locationId="loc-1" superCategorySlug="sports" />,
    );
    expect(await screen.findByText('Venue 2')).toBeInTheDocument();
    expect(screen.queryByText('Venue 1')).not.toBeInTheDocument();
  });

  it('does not filter when the header slug matches no super-category', async () => {
    setup(
      [
        catMock([{ id: 'c1', slug: 'food' }]),
        adMock([]),
        venuesMock(baseVars, [venue('1')]),
      ],
      <VenuesPage locationId="loc-1" superCategorySlug="unknown" />,
    );
    expect(await screen.findByText('Venue 1')).toBeInTheDocument();
  });

  it('debounces the search input and refetches with the term', async () => {
    setup(
      [
        catMock([]),
        adMock([]),
        venuesMock(baseVars, [venue('1')]),
        venuesMock({ ...baseVars, search: 'jazz' }, [venue('7', { venue_name: 'Jazz Bar' })]),
      ],
      <VenuesPage locationId="loc-1" />,
    );
    await screen.findByText('Venue 1');
    fireEvent.change(screen.getByLabelText('Search venues'), { target: { value: 'jazz' } });
    expect(await screen.findByText('Jazz Bar', {}, { timeout: 2000 })).toBeInTheDocument();
  });
});

describe('VenuesPage for a host', () => {
  afterEach(() => localStorage.clear());

  it("shows a signed-in host each venue's minimums on its card", async () => {
    localStorage.setItem('token', 'signed-in');
    const twoVenues = [venue('1'), venue('2')];
    const hostTerms = {
      request: { query: VENUE_HOST_TERMS, variables: { venue_ids: ['1', '2'] } },
      result: {
        data: {
          venueHostTerms: [
            { venue_id: '2', min_guests: 6, min_business: [], min_spend: 3000, cleaning_fee: 0, pet_fee: 0, deposit: 0, gst_enabled: false, suits_host: false },
          ],
        },
      },
    };
    setup([catMock([]), adMock([]), venuesMock(baseVars, twoVenues), hostTerms], <VenuesPage locationId="loc-1" />);

    expect(await screen.findByTestId('venue-card-terms-2')).toHaveTextContent(
      'Minimum spend ₹3,000.00 per booking · Paid for at least 6 guests',
    );
    expect(screen.queryByTestId('venue-card-terms-1')).not.toBeInTheDocument();
    // The one venue it has terms for hosts none of its categories: no badge, no filter.
    expect(screen.queryByTestId('venue-card-fits-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('venues-only-my-categories')).not.toBeInTheDocument();
  });

  it('marks the venues the host may pick in green, and one tap shows only them', async () => {
    localStorage.setItem('token', 'signed-in');
    const row = (id: string, suits: boolean) => ({
      venue_id: id, min_guests: 0, min_business: [], min_spend: 0, cleaning_fee: 0, pet_fee: 0, deposit: 0, gst_enabled: false, suits_host: suits,
    });
    const hostTerms = {
      request: { query: VENUE_HOST_TERMS, variables: { venue_ids: ['1', '2', '3'] } },
      result: { data: { venueHostTerms: [row('1', false), row('2', true), row('3', false)] } },
    };
    setup(
      [catMock([]), adMock([]), venuesMock(baseVars, [venue('1'), venue('2'), venue('3')]), hostTerms],
      <VenuesPage locationId="loc-1" />,
    );

    expect(await screen.findByTestId('venue-card-fits-2')).toHaveTextContent('Fits your category');
    expect(screen.queryByTestId('venue-card-fits-1')).not.toBeInTheDocument();
    const toggle = screen.getByTestId('venues-only-my-categories');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Venue 2')).toBeInTheDocument();
    expect(screen.queryByText('Venue 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Venue 3')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText('Venue 1')).toBeInTheDocument();
    expect(screen.getByText('Venue 3')).toBeInTheDocument();
  });

  it('asks nothing about terms for a signed-out visitor', async () => {
    setup([catMock([]), adMock([]), venuesMock(baseVars, [venue('1')])], <VenuesPage locationId="loc-1" />);
    expect(await screen.findByText('Venue 1')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-card-terms-1')).not.toBeInTheDocument();
  });
});
