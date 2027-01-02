import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { fallbackT } from '@/i18n/fallback';
import { DiscoverNearbyScreen } from '@/screens/DiscoverNearbyScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockCentre = { current: { status: 'locating' } as Record<string, unknown> };
const mockRetry = jest.fn();
const mockPods = {
  current: { rows: undefined, loading: false, failed: false } as Record<string, unknown>,
  calls: [] as unknown[][],
};
const mockRefetch = jest.fn();
const mockMapProps = { current: undefined as undefined | Record<string, unknown> };
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true, goBack: jest.fn() }),
}));
jest.mock('@/hooks/useNearbyCentre', () => ({
  useNearbyCentre: () => ({ ...mockCentre.current, retry: mockRetry }),
}));
jest.mock('@/hooks/useNearbyPods', () => ({
  useNearbyPods: (...args: unknown[]) => {
    mockPods.calls.push(args);
    return { ...mockPods.current, refetch: mockRefetch };
  },
}));
// The map section has its own suite; here it reports what the screen handed it and lets a test open a place.
jest.mock('@/components/discover-nearby/NearbyMapSection', () => ({
  NearbyMapSection: (p: {
    places: { key: string }[];
    radiusKm: number;
    layer: string;
    city?: string;
    onOpenPlace: (k: string) => void;
  }) => {
    mockMapProps.current = p;
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable testID="map-stub" onPress={() => p.onOpenPlace(p.places[0]?.key ?? 'none')}>
        <Text>{`${p.places.length} places ${p.radiusKm} km ${p.layer} ${p.city ?? ''}`}</Text>
      </Pressable>
    );
  },
}));
jest.mock('@/components/home/PodCard', () => ({
  POD_CARD_RAIL_WIDTH: 268,
  PodCard: ({ pod }: { pod: { id: string; pod_title: string } }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID={`card-${pod.id}`}>{pod.pod_title}</Text>;
  },
}));
jest.mock('@/components/AppSlider', () => ({
  AppSlider: (p: { testID: string; max: number; onValueChange: (v: number[]) => void }) => {
    const { Pressable } = jest.requireActual('react-native');
    return <Pressable testID={p.testID} onPress={() => p.onValueChange([p.max])} />;
  },
}));

const t = fallbackT;
const HERE = { lat: 26.85, lng: 80.95 };
const row = (id: string, lat: number) => ({
  distance_km: 1.2,
  lat,
  lng: 80.95,
  pod: {
    id,
    pod_id: id,
    pod_title: `Pod ${id}`,
    club_slug: 'club',
    pod_date_time: '2027-03-01T10:00:00.000Z',
    pod_type: 'FREE',
    pod_amount: 0,
    no_of_spots: 10,
    pod_attendees: [],
    pod_images_and_videos: [] as { url: string; type: string }[],
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockCentre.current = { status: 'ready', centre: HERE };
  mockPods.current = { rows: undefined, loading: true, failed: false };
  mockPods.calls = [];
  mockMapProps.current = undefined;
});

describe('DiscoverNearbyScreen', () => {
  it('lists the pods found under the map, and opens the one tapped', () => {
    mockPods.current = {
      rows: [row('a', 26.86), row('b', 26.87)],
      loading: false,
      failed: false,
    };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByText('Pod b')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('nearby-strip-a'));
    expect(mockNavigate).toHaveBeenCalledWith(
      'PodDetails',
      expect.objectContaining({ podSlug: 'a' }),
    );
  });

  it('shows a pod’s photo in the list, and never a video as one', () => {
    const withMedia = (id: string, type: string, url: string) => {
      const found = row(id, 26.86);
      return { ...found, pod: { ...found.pod, pod_images_and_videos: [{ url, type }] } };
    };
    mockPods.current = {
      rows: [
        withMedia('p', 'IMAGE', 'https://img.test/a.jpg'),
        withMedia('v', 'VIDEO', 'https://img.test/b.mp4'),
      ],
      loading: false,
      failed: false,
    };
    renderWithProviders(<DiscoverNearbyScreen />);
    const pictures = JSON.stringify(screen.toJSON());
    expect(pictures).toContain('img.test/a.jpg');
    expect(pictures).not.toContain('img.test/b.mp4');
  });

  it('has no list when nothing was found', () => {
    mockPods.current = { rows: [], loading: false, failed: false };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.queryByTestId('nearby-strip')).toBeNull();
  });

  it('shows the radar while it finds the member, asking for no pods yet', () => {
    mockCentre.current = { status: 'locating' };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByTestId('nearby-radar')).toBeOnTheScreen();
    expect(screen.getByText(t('discoverNearby.searching'))).toBeOnTheScreen();
    expect(mockPods.calls[0]).toEqual([null, 5, 30]);
    expect(screen.queryByTestId('nearby-summary')).toBeNull();
  });

  it('keeps the radar while the pods load', () => {
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByTestId('nearby-radar')).toBeOnTheScreen();
    expect(mockPods.calls[0]).toEqual([HERE, 5, 30]);
  });

  it('asks for a location when neither the device nor a city gives one', () => {
    mockCentre.current = { status: 'failed' };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByText(t('discoverNearby.noLocationTitle'))).toBeOnTheScreen();
    expect(screen.getByText(t('discoverNearby.noLocation'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('nearby-no-location-retry'));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it('offers a retry when the pods cannot be loaded', () => {
    mockPods.current = { rows: undefined, loading: false, failed: true, unavailable: false };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByText(t('discoverNearby.loadErrorTitle'))).toBeOnTheScreen();
    expect(screen.getByText(t('discoverNearby.loadError'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('nearby-load-error-retry'));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('says the feature is coming, with no retry, when the server does not know nearbyPods yet', () => {
    mockPods.current = { rows: undefined, loading: false, failed: true, unavailable: true };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByText(t('discoverNearby.unavailableTitle'))).toBeOnTheScreen();
    expect(screen.getByText(t('discoverNearby.unavailable'))).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-unavailable-retry')).toBeNull();
    expect(screen.queryByTestId('nearby-load-error')).toBeNull();
  });

  it('maps the pods, one pin per place, and says how many', () => {
    mockPods.current = {
      rows: [row('a', 26.86), row('b', 26.86), row('c', 26.87)],
      loading: false,
      failed: false,
    };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByTestId('map-stub')).toHaveTextContent('2 places 5 km theme', {
      exact: false,
    });
    expect(screen.getByTestId('nearby-summary')).toHaveTextContent(
      t('discoverNearby.foundMany', { vars: { count: 3, radius: 5 } }),
    );
  });

  it('says one pod in the singular and passes the fallback city to the map', () => {
    mockCentre.current = { status: 'ready', centre: HERE, city: 'Lucknow' };
    mockPods.current = { rows: [row('a', 26.86)], loading: false, failed: false };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.getByTestId('nearby-summary')).toHaveTextContent(
      t('discoverNearby.foundOne', { vars: { radius: 5 } }),
    );
    expect(mockMapProps.current?.city).toBe('Lucknow');
  });

  it('keeps the map style out of the way: set in the filter sheet, applied at once', () => {
    mockPods.current = { rows: [row('a', 26.86)], loading: false, failed: false };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.queryByTestId('nearby-layer-contrast')).toBeNull();
    fireEvent.press(screen.getByTestId('nearby-filter-open'));
    fireEvent.press(screen.getByTestId('nearby-layer-contrast'));
    expect(mockMapProps.current?.layer).toBe('contrast');
  });

  it('asks again with the distance and count from the filter, and closes the sheet', async () => {
    mockPods.current = { rows: [row('a', 26.86)], loading: false, failed: false };
    renderWithProviders(<DiscoverNearbyScreen />);
    fireEvent.press(screen.getByLabelText(t('discoverNearby.filterButton')));
    expect(screen.getByText(t('discoverNearby.filter.title'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('nearby-filter-radius_km'));
    fireEvent.press(screen.getByTestId('nearby-filter-apply'));
    await waitFor(() => expect(mockPods.calls.at(-1)).toEqual([HERE, 25, 30]));
    expect(screen.queryByTestId('nearby-filter-form')).toBeNull();
    fireEvent.press(screen.getByTestId('nearby-filter-open'));
    fireEvent.press(screen.getByTestId('nearby-filter-close'));
    expect(screen.queryByTestId('nearby-filter-form')).toBeNull();
  });

  it('opens a tapped place in the side panel and closes it', () => {
    mockPods.current = { rows: [row('a', 26.86)], loading: false, failed: false };
    renderWithProviders(<DiscoverNearbyScreen />);
    expect(screen.queryByTestId('card-a')).toBeNull();
    fireEvent.press(screen.getByTestId('map-stub'));
    expect(screen.getByTestId('card-a')).toHaveTextContent('Pod a');
    fireEvent.press(screen.getByTestId('nearby-panel-close'));
    expect(screen.queryByTestId('card-a')).toBeNull();
  });
});
