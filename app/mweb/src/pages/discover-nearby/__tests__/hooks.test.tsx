import type { ReactNode } from 'react';
import { MockedProvider } from '@apollo/client/testing/react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEARBY_CITY } from '../queries';
import { useNearbyCentre } from '../useNearbyCentre';
import { useNearbyMaps } from '../useNearbyMaps';
import { fakeMaps } from './fakeMaps';

const h = vi.hoisted(() => ({ load: vi.fn(), warn: vi.fn() }));
vi.mock('../googleMaps', () => ({ loadGoogleMaps: h.load }));
vi.mock('@duncit/logs', () => ({ logs: { mWeb: { warn: h.warn } } }));
vi.mock('../../../config/runtimeConfig', () => ({ getGoogleMapsApiKey: () => 'maps-key' }));

const LUCKNOW = { id: 'loc1', city: 'Lucknow', state: 'Uttar Pradesh', country: 'India' };
const cityMock = (location: typeof LUCKNOW | null) => ({
  request: { query: NEARBY_CITY, variables: { id: 'loc1' } },
  result: { data: { location: location && { __typename: 'Location', ...location } } },
});
const wrapper =
  (mocks: ReturnType<typeof cityMock>[] = []) =>
  ({ children }: { children: ReactNode }) => <MockedProvider mocks={mocks}>{children}</MockedProvider>;

type Success = (p: { coords: { latitude: number; longitude: number } }) => void;
const geo = { getCurrentPosition: vi.fn() };
const allowLocation = () =>
  geo.getCurrentPosition.mockImplementation((ok: Success) => ok({ coords: { latitude: 26.85, longitude: 80.95 } }));
const refuseLocation = () => geo.getCurrentPosition.mockImplementation((_ok: Success, fail: () => void) => fail());

beforeEach(() => {
  h.load.mockReset();
  h.warn.mockReset();
  geo.getCurrentPosition.mockReset();
  Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
});
afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('useNearbyMaps', () => {
  it('loads the API with the runtime key', async () => {
    const { api } = fakeMaps();
    h.load.mockResolvedValue(api);
    const { result } = renderHook(() => useNearbyMaps());
    await waitFor(() => expect(result.current.maps).toBe(api));
    expect(h.load).toHaveBeenCalledWith('maps-key');
    expect(result.current.failed).toBe(false);
  });

  it('reports a failed load, logs it, and loads again on retry', async () => {
    const { api } = fakeMaps();
    h.load.mockRejectedValueOnce(new Error('MAPS_SCRIPT_FAILED')).mockResolvedValueOnce(api);
    const { result } = renderHook(() => useNearbyMaps());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(h.warn).toHaveBeenCalledWith('discoverNearby', 'mapsLoad', { error: expect.any(Error) });
    act(() => result.current.retry());
    expect(result.current.failed).toBe(false);
    await waitFor(() => expect(result.current.maps).toBe(api));
  });

  it('ignores an answer that lands after the page has gone', async () => {
    let finish: (value: unknown) => void = () => undefined;
    h.load.mockReturnValue(new Promise((resolve, reject) => {
      finish = reject;
    }));
    const { result, unmount } = renderHook(() => useNearbyMaps());
    unmount();
    finish(new Error('late'));
    await Promise.resolve();
    expect(result.current.failed).toBe(false);
  });
});

describe('useNearbyCentre', () => {
  it('centres on the device when location is allowed', async () => {
    allowLocation();
    const { result } = renderHook(() => useNearbyCentre(null, 'loc1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', centre: { lat: 26.85, lng: 80.95 } }));
    expect(result.current).not.toHaveProperty('city');
  });

  it('is still locating while the device has not answered', () => {
    const { result } = renderHook(() => useNearbyCentre(null, 'loc1'), { wrapper: wrapper() });
    expect(result.current.status).toBe('locating');
  });

  it('falls back to the header city, geocoded, when location is refused', async () => {
    refuseLocation();
    const { api, geocode } = fakeMaps({
      geocode: () => Promise.resolve({ results: [{ geometry: { location: { lat: () => 26.84, lng: () => 80.94 } } }] }),
    });
    const { result } = renderHook(() => useNearbyCentre(api, 'loc1'), { wrapper: wrapper([cityMock(LUCKNOW)]) });
    expect(result.current.status).toBe('locating');
    await waitFor(() =>
      expect(result.current).toMatchObject({ status: 'ready', centre: { lat: 26.84, lng: 80.94 }, city: 'Lucknow' }),
    );
    expect(geocode).toHaveBeenCalledWith({ address: 'Lucknow, Uttar Pradesh, India' });
  });

  it('fails when the browser has no geolocation and no city is picked', async () => {
    Reflect.deleteProperty(navigator, 'geolocation');
    const { result } = renderHook(() => useNearbyCentre(null, ''), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe('failed'));
  });

  it('fails when the picked city no longer exists', async () => {
    refuseLocation();
    const { api } = fakeMaps();
    const { result } = renderHook(() => useNearbyCentre(api, 'loc1'), { wrapper: wrapper([cityMock(null)]) });
    await waitFor(() => expect(result.current.status).toBe('failed'));
  });

  it('fails when the geocoder finds nothing for the city', async () => {
    refuseLocation();
    const { api } = fakeMaps();
    const { result } = renderHook(() => useNearbyCentre(api, 'loc1'), { wrapper: wrapper([cityMock(LUCKNOW)]) });
    await waitFor(() => expect(result.current.status).toBe('failed'));
  });

  it('fails, and logs it, when the geocoder errors; retry asks the device again', async () => {
    refuseLocation();
    const { api } = fakeMaps({ geocode: () => Promise.reject(new Error('REQUEST_DENIED')) });
    const { result } = renderHook(() => useNearbyCentre(api, 'loc1'), { wrapper: wrapper([cityMock(LUCKNOW)]) });
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(h.warn).toHaveBeenCalledWith('discoverNearby', 'cityGeocode', { error: expect.any(Error) });
    allowLocation();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', centre: { lat: 26.85, lng: 80.95 } }));
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
  });

  it('drops a geocode answer that lands after the page has gone', async () => {
    refuseLocation();
    let answer: (value: unknown) => void = () => undefined;
    let refuse: (reason: unknown) => void = () => undefined;
    const pending = () =>
      new Promise((resolve, reject) => {
        answer = resolve;
        refuse = reject;
      });
    const first = fakeMaps({ geocode: pending as never });
    const { result, unmount } = renderHook(() => useNearbyCentre(first.api, 'loc1'), {
      wrapper: wrapper([cityMock(LUCKNOW)]),
    });
    await waitFor(() => expect(first.geocode).toHaveBeenCalled());
    unmount();
    answer({ results: [] });
    refuse(new Error('late'));
    await Promise.resolve();
    expect(result.current.status).toBe('locating');
  });
});
