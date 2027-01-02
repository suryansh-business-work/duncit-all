import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { radii } from '@duncit/auth-tokens';
import { VenueImagesGrid } from '@/components/details/VenueImagesGrid';
import { VenueInfoCard } from '@/components/details/venue/VenueInfoCard';
import { VenueOffers } from '@/components/details/venue/VenueOffers';
import { VenueSummary } from '@/components/details/venue/VenueSummary';
import type { ClubPod } from '@/hooks/useDetails';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { renderWithProviders } from '@/utils/test-utils';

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
  }) as unknown as PublicVenueDetails;

const pod = (id: string, when: number) =>
  ({
    id,
    pod_date_time: new Date(when).toISOString(),
    pod_end_date_time: new Date(when + 3_600_000).toISOString(),
  }) as unknown as ClubPod;

const DAY = 86_400_000;

describe('VenueSummary', () => {
  it('names the venue with its type, Duncit rating, tags and description', () => {
    renderWithProviders(
      <VenueSummary venue={venueWith()} rating={{ average: 4.5, count: 12 } as never} />,
    );
    expect(screen.getByText('Sunset Cafe')).toBeOnTheScreen();
    expect(screen.getByText('CAFE')).toBeOnTheScreen();
    expect(screen.getByText('Rooftop')).toBeOnTheScreen();
    expect(screen.getByText('Cosy spot')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-summary-rating')).toHaveTextContent(/4\.5 · 12 ratings/);
  });

  it('shows no rating chip before one exists, and drops what the venue has not set', () => {
    const bare = venueWith({ venue_type: null, tags: null, description: null });
    const { rerender } = renderWithProviders(<VenueSummary venue={bare} rating={null} />);
    expect(screen.queryByTestId('venue-summary-rating')).toBeNull();
    expect(screen.queryByText('CAFE')).toBeNull();

    rerender(<VenueSummary venue={bare} rating={{ average: 0, count: 0 } as never} />);
    expect(screen.queryByTestId('venue-summary-rating')).toBeNull();
  });
});

describe('VenueInfoCard', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  beforeEach(() => open.mockClear());

  it('shows the address, capacity and the pods still coming, and opens the map on request', () => {
    const pods = [
      pod('a', Date.now() + DAY),
      pod('b', Date.now() + 2 * DAY),
      pod('c', Date.now() - DAY),
    ];
    renderWithProviders(<VenueInfoCard venue={venueWith()} pods={pods} />);

    expect(screen.getByTestId('venue-info-address')).toHaveTextContent('12 Main St, Pune');
    expect(screen.getByText('Up to 40 people')).toBeOnTheScreen();
    expect(screen.getByText('2 pods coming up')).toBeOnTheScreen();
    const map = screen.getByTestId('venue-info-map');
    expect(map).toHaveProp('aria-expanded', false);
    fireEvent.press(map);
    expect(screen.getByTestId('venue-info-map')).toHaveProp('aria-expanded', true);
    fireEvent.press(screen.getByTestId('venue-info-map'));
    expect(screen.getByTestId('venue-info-map')).toHaveProp('aria-expanded', false);

    fireEvent.press(screen.getByTestId('venue-info-directions'));
    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/dir/?api=1&destination=12%20Main%20St%2C%20Pune',
    );
  });

  it('routes to the pin when there is no written address', () => {
    const pinned = venueWith({
      address_line1: null,
      city: null,
      lat: 18.5,
      lng: 73.8,
      capacity: 0,
    });
    renderWithProviders(<VenueInfoCard venue={pinned} pods={[]} />);
    expect(screen.queryByTestId('venue-info-address')).toBeNull();
    expect(screen.queryByTestId('venue-info-people')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-info-directions'));
    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/dir/?api=1&destination=18.5%2C73.8',
    );
  });

  it('keeps the people row without a place, and one pod reads in the singular', () => {
    const nowhere = venueWith({ address_line1: null, city: null, capacity: null });
    renderWithProviders(<VenueInfoCard venue={nowhere} pods={[pod('a', Date.now() + DAY)]} />);
    expect(screen.queryByTestId('venue-info-place')).toBeNull();
    expect(screen.getByText('1 pod coming up')).toBeOnTheScreen();
    expect(screen.queryByText(/Up to/)).toBeNull();
  });

  it('shows nothing when there is nothing to say', () => {
    const nothing = venueWith({ address_line1: null, city: null, capacity: 0 });
    renderWithProviders(<VenueInfoCard venue={nothing} pods={[]} />);
    expect(screen.queryByTestId('venue-info-card')).toBeNull();
  });
});

describe('VenueOffers', () => {
  it('shows four items, then every group on "Show all", and folds back', () => {
    renderWithProviders(<VenueOffers venue={venueWith()} />);
    expect(screen.getByText('Projector')).toBeOnTheScreen();
    expect(screen.queryByText('CCTV')).toBeNull();
    expect(screen.getByText('Show all 5')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('venue-offers-toggle'));
    expect(screen.getByText('CCTV')).toBeOnTheScreen();
    expect(screen.getByText('Facilities')).toBeOnTheScreen();
    expect(screen.getByText('Show less')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('venue-offers-toggle'));
    expect(screen.queryByText('CCTV')).toBeNull();
  });

  it('offers no toggle for a short list, skips empty groups and hides with nothing', () => {
    const { rerender } = renderWithProviders(
      <VenueOffers
        venue={venueWith({ amenities: ['Wifi'], facilities: null, security: undefined })}
      />,
    );
    expect(screen.getByText('Wifi')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-offers-toggle')).toBeNull();

    rerender(<VenueOffers venue={venueWith({ amenities: null, facilities: [], security: [] })} />);
    expect(screen.queryByTestId('venue-offers')).toBeNull();
  });

  it('opens a group list without the groups that have nothing', () => {
    renderWithProviders(
      <VenueOffers
        venue={venueWith({ amenities: ['a', 'b', 'c', 'd', 'e'], facilities: [], security: [] })}
      />,
    );
    fireEvent.press(screen.getByTestId('venue-offers-toggle'));
    expect(screen.getByText('e')).toBeOnTheScreen();
    expect(screen.queryByText('Facilities')).toBeNull();
  });
});

describe('VenueImagesGrid', () => {
  const photos = (count: number) => Array.from({ length: count }, (_, index) => `http://p${index}`);

  it('shows one large photo beside two, and "See all" opens every one from the start', () => {
    const onOpen = jest.fn();
    renderWithProviders(<VenueImagesGrid images={photos(6)} onOpen={onOpen} />);
    const tiles = screen.getAllByTestId('venue-gallery-image');
    expect(tiles).toHaveLength(3);
    // A photo's corners are 4px, no more.
    tiles.forEach((tile) => expect(tile).toHaveStyle({ borderTopLeftRadius: radii.xs }));
    tiles.forEach((tile) => fireEvent.press(tile));
    expect(onOpen.mock.calls).toEqual([[1], [2], [3]]);
    fireEvent.press(screen.getByTestId('venue-gallery-see-all'));
    expect(onOpen).toHaveBeenLastCalledWith(0);
    expect(screen.getByText('See all 6')).toBeOnTheScreen();
  });

  it('stands a second photo as tall as the first', () => {
    renderWithProviders(<VenueImagesGrid images={photos(3)} onOpen={jest.fn()} />);
    const tiles = screen.getAllByTestId('venue-gallery-image');
    expect(tiles).toHaveLength(2);
    tiles.forEach((tile) => expect(tile.props.style).toHaveProperty('height', 184));
  });

  it('is left out when the cover is the only photo', () => {
    renderWithProviders(<VenueImagesGrid images={photos(1)} onOpen={jest.fn()} />);
    expect(screen.queryByTestId('venue-gallery-image')).toBeNull();
  });
});
