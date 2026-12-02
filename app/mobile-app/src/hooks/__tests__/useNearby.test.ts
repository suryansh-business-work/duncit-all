import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { logs } from '@duncit/logs';

import { useNearbyCentre } from '@/hooks/useNearbyCentre';
import { useNearbyPods } from '@/hooks/useNearbyPods';
import { graphqlRequest } from '@/services/graphql.client';
import { useLocationStore } from '@/stores/location.store';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  geocodeAsync: jest.fn(),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const loc = jest.mocked(Location);
const request = jest.mocked(graphqlRequest);
const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);

const HERE = { lat: 26.85, lng: 80.95 };
const allow = () => {
  loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
  loc.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: 26.85, longitude: 80.95 },
  } as never);
};
const refuse = () =>
  loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);

beforeEach(() => {
  jest.clearAllMocks();
  useLocationStore.setState({ cityLabel: 'Lucknow', countryName: 'India' });
});

describe('useNearbyCentre', () => {
  it('starts locating, then centres on the device when location is allowed', async () => {
    allow();
    const { result } = renderHook(() => useNearbyCentre());
    expect(result.current.status).toBe('locating');
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', centre: HERE }));
    expect(result.current).not.toHaveProperty('city');
    expect(loc.geocodeAsync).not.toHaveBeenCalled();
  });

  it('falls back to the header city, geocoded, when location is refused', async () => {
    refuse();
    loc.geocodeAsync.mockResolvedValue([{ latitude: 26.84, longitude: 80.94 }] as never);
    const { result } = renderHook(() => useNearbyCentre());
    await waitFor(() =>
      expect(result.current).toMatchObject({
        status: 'ready',
        centre: { lat: 26.84, lng: 80.94 },
        city: 'Lucknow',
      }),
    );
    expect(loc.geocodeAsync).toHaveBeenCalledWith('Lucknow, India');
  });

  it('logs a device failure and still tries the city', async () => {
    loc.requestForegroundPermissionsAsync.mockRejectedValue(new Error('no services'));
    loc.geocodeAsync.mockResolvedValue([{ latitude: 1, longitude: 2 }] as never);
    const { result } = renderHook(() => useNearbyCentre());
    await waitFor(() =>
      expect(result.current).toMatchObject({ status: 'ready', centre: { lat: 1, lng: 2 } }),
    );
    expect(warn).toHaveBeenCalledWith('discoverNearby', 'devicePoint', {
      error: expect.any(Error),
    });
  });

  it('fails when there is no city to fall back to', async () => {
    refuse();
    useLocationStore.setState({ cityLabel: '', countryName: '' });
    const { result } = renderHook(() => useNearbyCentre());
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(loc.geocodeAsync).not.toHaveBeenCalled();
  });

  it('fails when the geocoder finds nothing, and asks the device again on retry', async () => {
    refuse();
    loc.geocodeAsync.mockResolvedValue([] as never);
    const { result } = renderHook(() => useNearbyCentre());
    await waitFor(() => expect(result.current.status).toBe('failed'));
    allow();
    act(() => result.current.retry());
    expect(result.current.status).toBe('locating');
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', centre: HERE }));
    expect(loc.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(2);
  });

  it('fails, and logs it, when the geocoder errors; geocodes the city alone without a country', async () => {
    refuse();
    useLocationStore.setState({ cityLabel: 'Lucknow', countryName: '' });
    loc.geocodeAsync.mockRejectedValue(new Error('rate limited'));
    const { result } = renderHook(() => useNearbyCentre());
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(loc.geocodeAsync).toHaveBeenCalledWith('Lucknow');
    expect(warn).toHaveBeenCalledWith('discoverNearby', 'cityGeocode', {
      error: expect.any(Error),
    });
  });

  it('drops an answer that lands after the screen has gone', async () => {
    let grant: (value: unknown) => void = () => undefined;
    loc.requestForegroundPermissionsAsync.mockReturnValue(
      new Promise((resolve) => (grant = resolve)) as never,
    );
    loc.getCurrentPositionAsync.mockResolvedValue({
      coords: { latitude: 1, longitude: 1 },
    } as never);
    const { result, unmount } = renderHook(() => useNearbyCentre());
    unmount();
    await act(async () => grant({ status: 'granted' }));
    expect(result.current.status).toBe('locating');
  });
});

const row = { distance_km: 0.5, lat: 26.86, lng: 80.95, pod: { id: 'p1' } };

describe('useNearbyPods', () => {
  it('asks nothing until there is a centre', () => {
    const { result } = renderHook(() => useNearbyPods(null, 5, 30));
    expect(request).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ rows: undefined, loading: false, failed: false });
  });

  it('asks for the live pods around the centre within the filter', async () => {
    request.mockResolvedValue({ nearbyPods: [row] });
    const { result } = renderHook(() => useNearbyPods(HERE, 8, 40));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.rows).toEqual([row]));
    expect(result.current.loading).toBe(false);
    expect(request).toHaveBeenCalledWith(expect.anything(), {
      input: { lat: 26.85, lng: 80.95, radius_km: 8, limit: 40 },
    });
  });

  it('reports a failed request, logs it, and asks again on refetch', async () => {
    request.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ nearbyPods: [] });
    const { result } = renderHook(() => useNearbyPods(HERE, 5, 30));
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.unavailable).toBe(false);
    expect(warn).toHaveBeenCalledWith('discoverNearby', 'nearbyPods', { error: expect.any(Error) });
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.rows).toEqual([]));
    expect(result.current.failed).toBe(false);
  });

  it('says the server does not know nearbyPods yet when an older server refuses the field', async () => {
    request.mockRejectedValueOnce(new Error('Cannot query field "nearbyPods" on type "Query".'));
    const { result } = renderHook(() => useNearbyPods(HERE, 5, 30));
    await waitFor(() => expect(result.current.unavailable).toBe(true));
    expect(result.current.failed).toBe(true);
  });

  it('drops the answer to an older filter, keeping only the latest', async () => {
    let finishOld: (value: unknown) => void = () => undefined;
    let failOld: (reason: unknown) => void = () => undefined;
    request
      .mockReturnValueOnce(
        new Promise((resolve, reject) => {
          finishOld = resolve;
          failOld = reject;
        }) as never,
      )
      .mockResolvedValueOnce({ nearbyPods: [row] });
    const { result, rerender } = renderHook(
      ({ radius }: { radius: number }) => useNearbyPods(HERE, radius, 30),
      {
        initialProps: { radius: 5 },
      },
    );
    rerender({ radius: 10 });
    await waitFor(() => expect(result.current.rows).toEqual([row]));
    await act(async () => {
      finishOld({ nearbyPods: [] });
      failOld(new Error('late'));
    });
    expect(result.current.rows).toEqual([row]);
    expect(result.current.failed).toBe(false);
  });

  it('does not show a failure from an older filter once a newer answer is in', async () => {
    let failOld: (reason: unknown) => void = () => undefined;
    request
      .mockReturnValueOnce(new Promise((_resolve, reject) => (failOld = reject)) as never)
      .mockResolvedValueOnce({ nearbyPods: [row] });
    const { result, rerender } = renderHook(
      ({ limit }: { limit: number }) => useNearbyPods(HERE, 5, limit),
      {
        initialProps: { limit: 30 },
      },
    );
    rerender({ limit: 60 });
    await waitFor(() => expect(result.current.rows).toEqual([row]));
    await act(async () => failOld(new Error('late')));
    expect(result.current.failed).toBe(false);
    expect(result.current.loading).toBe(false);
  });
});
