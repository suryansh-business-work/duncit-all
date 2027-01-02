import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { radii } from '@duncit/auth-tokens';
import { VENUE_DUNCIT_RATING } from '../../venue-feedback/queries';
import { VENUE_PODS } from '../../venues-page/VenuePodsSection';
import VenueImagesGrid from '../../venues-page/VenueImagesGrid';
import type { PublicVenue } from '../queries';
import VenueInfoCard from '../VenueInfoCard';
import VenueOffers from '../VenueOffers';
import VenueSummary from '../VenueSummary';

vi.mock('../../../components/VenueMapPreview', () => ({
  default: () => <div data-testid="map-stub">map</div>,
}));

const venueWith = (over: Record<string, unknown> = {}) =>
  ({
    id: 'v1',
    venue_name: 'Sunset Cafe',
    venue_type: 'CAFE',
    description: 'Cosy spot',
    capacity: 40,
    tags: ['Rooftop'],
    address_line1: '12 Main St',
    city: 'Pune',
    lat: null,
    lng: null,
    amenities: ['Wifi', 'Parking', 'AC'],
    facilities: ['Projector'],
    security: ['CCTV'],
    ...over,
  }) as unknown as PublicVenue;

const DAY = 86_400_000;

const pod = (id: string, when: number) => ({
  __typename: 'Pod',
  id,
  pod_date_time: new Date(when).toISOString(),
  pod_end_date_time: new Date(when + 3_600_000).toISOString(),
});

const podsMock = (pods: unknown[]) => ({
  request: { query: VENUE_PODS, variables: () => true },
  result: { data: { pods } },
});

const ratingMock = (count: number) => ({
  request: { query: VENUE_DUNCIT_RATING, variables: () => true },
  result: {
    data: {
      venueDuncitRating: { __typename: 'VenueDuncitRating', venue_id: 'v1', average: 4.5, count, recent: [] },
    },
  },
});

const renderWith = (ui: ReactElement, mocks: unknown[] = []) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter>{ui}</MemoryRouter>
    </MockedProvider>,
  );

describe('VenueSummary', () => {
  it('names the venue with its type, Duncit rating, tags and description', async () => {
    renderWith(<VenueSummary venue={venueWith()} />, [ratingMock(12)]);
    expect(screen.getByRole('heading', { name: 'Sunset Cafe', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('CAFE')).toBeInTheDocument();
    expect(screen.getByText('Rooftop')).toBeInTheDocument();
    expect(screen.getByText('Cosy spot')).toBeInTheDocument();
    expect(await screen.findByTestId('venue-summary-rating')).toHaveTextContent('4.5 · 12 ratings');
  });

  it('shows no rating chip for an unrated venue, and drops what is not set', async () => {
    renderWith(<VenueSummary venue={venueWith({ venue_type: '', tags: null, description: '' })} />, [ratingMock(0)]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('venue-summary-rating')).not.toBeInTheDocument();
    expect(screen.queryByText('CAFE')).not.toBeInTheDocument();
    expect(screen.queryByText('Cosy spot')).not.toBeInTheDocument();
  });
});

describe('VenueInfoCard', () => {
  it('shows the address, capacity and pods still coming, and opens the map on request', async () => {
    const pods = [pod('a', Date.now() + DAY), pod('b', Date.now() + 2 * DAY), pod('c', Date.now() - DAY)];
    renderWith(<VenueInfoCard venue={venueWith()} />, [podsMock(pods)]);

    expect(screen.getByTestId('venue-info-address')).toHaveTextContent('12 Main St, Pune');
    expect(screen.getByText('Up to 40 people')).toBeInTheDocument();
    expect(await screen.findByText('2 pods coming up')).toBeInTheDocument();

    const toggle = screen.getByTestId('venue-info-map');
    expect(screen.queryByTestId('map-stub')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('map-stub')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.queryByTestId('map-stub')).not.toBeInTheDocument();

    const directions = screen.getByTestId('venue-info-directions');
    expect(directions).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=12%20Main%20St%2C%20Pune',
    );
    expect(directions).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('routes to the pin when there is no written address', () => {
    renderWith(<VenueInfoCard venue={venueWith({ address_line1: '', city: '', lat: 18.5, lng: 73.8, capacity: 0 })} />);
    expect(screen.queryByTestId('venue-info-address')).not.toBeInTheDocument();
    expect(screen.queryByTestId('venue-info-people')).not.toBeInTheDocument();
    expect(screen.getByTestId('venue-info-directions')).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=18.5%2C73.8',
    );
  });

  it('keeps the people row without a place', async () => {
    renderWith(<VenueInfoCard venue={venueWith({ address_line1: '', city: '', capacity: 0 })} />, [
      podsMock([pod('a', Date.now() + DAY)]),
    ]);
    expect(await screen.findByText('1 pod coming up')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-info-place')).not.toBeInTheDocument();
    expect(screen.queryByText(/Up to/)).not.toBeInTheDocument();
  });

  it('shows nothing when there is nothing to say', () => {
    const { container } = renderWith(<VenueInfoCard venue={venueWith({ address_line1: '', city: '', capacity: 0 })} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('VenueOffers', () => {
  it('shows four items, then every group on "Show all", and folds back', () => {
    renderWith(<VenueOffers venue={venueWith()} />);
    expect(screen.getByText('Projector')).toBeInTheDocument();
    expect(screen.queryByText('CCTV')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Show all 5' });
    fireEvent.click(toggle);
    expect(screen.getByText('CCTV')).toBeInTheDocument();
    expect(screen.getByText('Facilities')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.queryByText('CCTV')).not.toBeInTheDocument();
  });

  it('offers no toggle for a short list and hides with nothing', () => {
    const { unmount } = renderWith(
      <VenueOffers venue={venueWith({ amenities: ['Wifi'], facilities: null, security: undefined })} />,
    );
    expect(screen.getByText('Wifi')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-offers-toggle')).not.toBeInTheDocument();
    unmount();

    const { container } = renderWith(
      <VenueOffers venue={venueWith({ amenities: null, facilities: [], security: [] })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('VenueImagesGrid', () => {
  const photos = (count: number) => Array.from({ length: count }, (_, index) => `https://img/${index}.jpg`);

  it('shows one large photo beside two, and "See all" opens every one from the start', () => {
    const onOpen = vi.fn();
    renderWith(<VenueImagesGrid images={photos(6)} venueName="Hall" onOpen={onOpen} />);
    const tiles = screen.getAllByTestId('venue-gallery-image');
    expect(tiles).toHaveLength(3);
    // A photo's corners are 4px, no more.
    tiles.forEach((tile) => expect(tile).toHaveStyle({ borderRadius: `${radii.xs}px` }));
    tiles.forEach((tile) => fireEvent.click(tile));
    expect(onOpen.mock.calls).toEqual([[1], [2], [3]]);
    fireEvent.click(screen.getByRole('button', { name: /See all 6/ }));
    expect(onOpen).toHaveBeenLastCalledWith(0);
  });

  it.each([2, 3])('fills the row with %i photos', (count) => {
    renderWith(<VenueImagesGrid images={photos(count)} venueName="Hall" onOpen={vi.fn()} />);
    expect(screen.getAllByTestId('venue-gallery-image')).toHaveLength(count - 1);
  });

  it('is left out when the cover is the only photo', () => {
    renderWith(<VenueImagesGrid images={photos(1)} venueName="Hall" onOpen={vi.fn()} />);
    expect(screen.queryByTestId('venue-gallery-image')).not.toBeInTheDocument();
  });
});
