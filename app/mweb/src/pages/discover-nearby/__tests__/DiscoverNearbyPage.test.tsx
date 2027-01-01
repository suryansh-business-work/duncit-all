import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NearbyPlace } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';
import DiscoverNearbyPage from '..';
import { NEARBY_PODS, type NearbyPodData } from '../queries';
import type { NearbyCentre } from '../useNearbyCentre';

const h = vi.hoisted(() => ({
  maps: { maps: null as unknown, failed: false, retry: vi.fn() },
  centre: { status: 'locating' } as Record<string, unknown>,
  retryCentre: vi.fn(),
  navigate: vi.fn(),
  mapProps: undefined as undefined | { radiusKm: number; places: NearbyPlace<NearbyPodData>[]; layer: string; onOpenPlace: (p: unknown) => void },
}));
vi.mock('../useNearbyMaps', () => ({ useNearbyMaps: () => h.maps }));
vi.mock('../useNearbyCentre', () => ({ useNearbyCentre: () => ({ ...h.centre, retry: h.retryCentre }) }));
vi.mock('../../../app/AppLocationContext', () => ({ useAppLocation: () => ({ locationId: 'loc1', zoneName: '' }) }));
vi.mock('react-router', async (actual) => ({ ...(await actual<typeof import('react-router')>()), useNavigate: () => h.navigate }));
// The map has its own suite; here it reports what the page handed it and lets a test open a place.
vi.mock('../NearbyMap', () => ({
  default: (p: NonNullable<typeof h.mapProps>) => {
    h.mapProps = p;
    return (
      <button type="button" data-testid="map-stub" onClick={() => p.onOpenPlace(p.places[0])}>
        {p.places.length} places {p.radiusKm} km {p.layer}
      </button>
    );
  },
}));
vi.mock('../../home-page/PodCard', () => ({ default: (p: { pod: NearbyPodData }) => <div data-testid="card">{p.pod.pod_title}</div> }));

const HERE = { lat: 26.85, lng: 80.95 };
const podRow = (id: string, lat: number) => ({
  __typename: 'NearbyPod',
  distance_km: 1.2,
  lat,
  lng: 80.95,
  pod: {
    __typename: 'Pod',
    id,
    pod_id: id,
    pod_title: `Pod ${id}`,
    pod_date_time: '2026-12-05T10:00:00.000Z',
    pod_end_date_time: null,
    pod_type: 'FREE',
    pod_amount: 0,
    pod_attendees: [],
    seats_taken: 0,
    no_of_spots: 10,
    attendance: null,
    host_names: [],
    pod_images_and_videos: [],
    club_id: 'c1',
    club_slug: 'club',
    place_label: null,
    place_detail: null,
  },
});
const nearbyMock = (rows: ReturnType<typeof podRow>[], input = { ...HERE, radius_km: 5, limit: 30 }) => ({
  request: { query: NEARBY_PODS, variables: { input } },
  result: { data: { nearbyPods: rows } },
});
const unknownFieldMock = {
  request: { query: NEARBY_PODS, variables: { input: { ...HERE, radius_km: 5, limit: 30 } } },
  result: { errors: [{ message: 'Cannot query field "nearbyPods" on type "Query".' }] },
};
const failingMock = { request: { query: NEARBY_PODS, variables: { input: { ...HERE, radius_km: 5, limit: 30 } } }, error: new Error('down') };

const ready = (city?: string): NearbyCentre => ({ status: 'ready', centre: HERE, city });
function renderPage(mocks: unknown[] = []) {
  return render(
    <MockedProvider mocks={mocks as never}>
      <MemoryRouter>
        <DiscoverNearbyPage />
      </MemoryRouter>
    </MockedProvider>,
  );
}

beforeEach(() => {
  h.maps = { maps: { api: true }, failed: false, retry: vi.fn() };
  h.centre = ready();
  h.mapProps = undefined;
  h.navigate.mockReset();
  h.retryCentre.mockReset();
});

describe('DiscoverNearbyPage', () => {
  it('shows the radar while it finds the member', () => {
    h.centre = { status: 'locating' };
    renderPage();
    expect(screen.getByTestId('nearby-radar')).toHaveTextContent(fallbackT('discoverNearby.searching'));
    expect(screen.getByTestId('nearby-radar')).toHaveTextContent(fallbackT('discoverNearby.searchingHint', { vars: { radius: 5 } }));
  });

  it('keeps the radar until the map script is in, even with the pods already answered', async () => {
    h.maps = { maps: null, failed: false, retry: vi.fn() };
    renderPage([nearbyMock([podRow('a', 26.86)])]);
    expect(await screen.findByTestId('nearby-summary')).toBeInTheDocument();
    expect(screen.getByTestId('nearby-radar')).toBeInTheDocument();
    expect(screen.queryByTestId('map-stub')).toBeNull();
  });

  it('offers a retry when the map cannot load', () => {
    h.maps = { maps: null, failed: true, retry: vi.fn() };
    h.centre = { status: 'locating' };
    renderPage();
    expect(screen.getByTestId('nearby-map-error')).toHaveTextContent(fallbackT('discoverNearby.mapErrorTitle'));
    expect(screen.getByTestId('nearby-map-error')).toHaveTextContent(fallbackT('discoverNearby.mapError'));
    fireEvent.click(screen.getByTestId('nearby-map-error-retry'));
    expect(h.maps.retry).toHaveBeenCalledTimes(1);
  });

  it('asks for a location when neither the device nor a city gives one', () => {
    h.centre = { status: 'failed' };
    renderPage();
    expect(screen.getByTestId('nearby-no-location')).toHaveTextContent(fallbackT('discoverNearby.noLocationTitle'));
    expect(screen.getByTestId('nearby-no-location')).toHaveTextContent(fallbackT('discoverNearby.noLocation'));
    fireEvent.click(screen.getByTestId('nearby-no-location-retry'));
    expect(h.retryCentre).toHaveBeenCalledTimes(1);
  });

  it('maps the pods in range, one pin per place, and says how many', async () => {
    renderPage([nearbyMock([podRow('a', 26.86), podRow('b', 26.86), podRow('c', 26.87)])]);
    expect(await screen.findByTestId('map-stub')).toHaveTextContent('2 places 5 km theme');
    expect(screen.getByTestId('nearby-summary')).toHaveTextContent(fallbackT('discoverNearby.foundMany', { vars: { count: 3, radius: 5 } }));
    // The same pods under the map, each one a way into its page.
    expect(screen.getByTestId('nearby-strip-c')).toHaveTextContent('Pod c');
    expect(screen.queryByTestId('nearby-empty')).toBeNull();
  });

  it('says one pod in the singular, and notes the city when the map is centred on it', async () => {
    h.centre = ready('Lucknow');
    renderPage([nearbyMock([podRow('a', 26.86)])]);
    expect(await screen.findByTestId('nearby-summary')).toHaveTextContent(fallbackT('discoverNearby.foundOne', { vars: { radius: 5 } }));
    expect(screen.getByTestId('nearby-city-fallback')).toHaveTextContent(fallbackT('discoverNearby.cityFallback', { vars: { city: 'Lucknow' } }));
  });

  it('keeps the map and suggests a wider distance when nothing is in range', async () => {
    renderPage([nearbyMock([])]);
    expect(await screen.findByTestId('nearby-empty')).toHaveTextContent(fallbackT('discoverNearby.empty', { vars: { radius: 5 } }));
    expect(screen.getByTestId('map-stub')).toBeInTheDocument();
  });

  it('says the feature is coming, with no retry, when the server does not know nearbyPods yet', async () => {
    renderPage([unknownFieldMock]);
    expect(await screen.findByTestId('nearby-unavailable')).toHaveTextContent(fallbackT('discoverNearby.unavailableTitle'));
    expect(screen.getByTestId('nearby-unavailable')).toHaveTextContent(fallbackT('discoverNearby.unavailable'));
    expect(screen.queryByTestId('nearby-unavailable-retry')).toBeNull();
  });

  it('offers a retry when the pods cannot be loaded', async () => {
    renderPage([failingMock, nearbyMock([podRow('a', 26.86)])]);
    fireEvent.click(await screen.findByTestId('nearby-load-error-retry'));
    expect(await screen.findByTestId('map-stub')).toHaveTextContent('1 places');
  });

  it('asks again with the distance and count from the filter', async () => {
    renderPage([nearbyMock([podRow('a', 26.86)]), nearbyMock([], { ...HERE, radius_km: 12, limit: 30 })]);
    await screen.findByTestId('map-stub');
    fireEvent.click(screen.getByTestId('nearby-filter-open'));
    expect(await screen.findByText(fallbackT('discoverNearby.filter.title'))).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider', { name: fallbackT('discoverNearby.filter.radius') }), { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('nearby-filter-apply'));
    expect(await screen.findByTestId('nearby-empty')).toHaveTextContent(fallbackT('discoverNearby.empty', { vars: { radius: 12 } }));
    expect(h.mapProps?.radiusKm).toBe(12);
    await waitFor(() => expect(screen.queryByTestId('nearby-filter-form')).toBeNull());
  });

  it('closes the filter with Escape and keeps the distance', async () => {
    renderPage([nearbyMock([podRow('a', 26.86)])]);
    await screen.findByTestId('map-stub');
    fireEvent.click(screen.getByTestId('nearby-filter-open'));
    fireEvent.keyDown(await screen.findByTestId('nearby-filter-form'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('nearby-filter-form')).toBeNull());
    expect(h.mapProps?.radiusKm).toBe(5);
  });

  it('switches the map style and opens a pin into the drawer, and goes back', async () => {
    renderPage([nearbyMock([podRow('a', 26.86)])]);
    await screen.findByTestId('map-stub');
    expect(screen.queryByTestId('nearby-layer-contrast')).toBeNull();
    fireEvent.click(screen.getByTestId('nearby-filter-open'));
    fireEvent.click(await screen.findByTestId('nearby-layer-contrast'));
    expect(screen.getByTestId('map-stub')).toHaveTextContent('contrast');
    fireEvent.keyDown(screen.getByTestId('nearby-filter-form'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('nearby-filter-form')).toBeNull());
    fireEvent.click(screen.getByTestId('map-stub'));
    expect(await screen.findByTestId('card')).toHaveTextContent('Pod a');
    fireEvent.click(screen.getByTestId('nearby-drawer-close'));
    await waitFor(() => expect(screen.queryByTestId('card')).toBeNull());
    fireEvent.click(screen.getByTestId('nearby-back'));
    expect(h.navigate).toHaveBeenCalledWith(-1);
  });
});
