import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { logs } from '@duncit/logs';

import { askLocationNext, isLocationAskPending } from '../../../user-info/sign-in-location';
import { APPLY_LOCATION_EVENT } from '../queries';
import { useHeaderLocation } from '../useHeaderLocation';

/* The header as a person meets it right after a login or a signup: the browser's answer is stubbed, all else is real. */
const h = vi.hoisted(() => ({ persist: vi.fn(() => Promise.resolve({})) }));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useMutation: () => [h.persist],
}));
vi.mock('../../../config/runtimeConfig', () => ({ getGoogleMapsApiKey: () => 'key' }));

const LOCATIONS = [
  { id: 'loc-del', location_name: 'Delhi' },
  { id: 'loc-lko', location_name: 'Lucknow', location_zones: [{ zone_name: 'Gomti Nagar', pincode: '226010' }] },
];
type Me = { selected_location_id?: string | null; city?: string | null };

let allow: (position: unknown) => void;
let refuse: (error: unknown) => void;
const getCurrentPosition = vi.fn((ok: typeof allow, fail: typeof refuse) => {
  allow = ok;
  refuse = fail;
});
const deviceIsIn = (city: string, pincode = '') =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ status: 'OK', results: [{ address_components: [{ long_name: city, types: ['locality'] }, { long_name: pincode, types: ['postal_code'] }] }] }),
  }));

const header = (me: Me = {}, meSettled = true) =>
  renderHook(
    (props: { meSettled: boolean }) => {
      const [id, setId] = useState('');
      const [zone, setZone] = useState('');
      const loc = useHeaderLocation({ me, meSettled: props.meSettled, locations: LOCATIONS, selectedLocationId: id, selectedZoneName: zone, onLocationChange: setId, onZoneChange: setZone });
      return { id, zone, dialog: loc.dialog };
    },
    { initialProps: { meSettled } },
  );
const found = () => act(async () => allow({ coords: { latitude: 26.8, longitude: 81 } }));
const refused = () => act(async () => refuse({ code: 1 }));

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
  askLocationNext();
});
afterEach(() => vi.unstubAllGlobals());

describe('the location right after a sign-in', () => {
  it('waits for the account, then asks once and never shows the first city on the list', async () => {
    deviceIsIn('Lucknow', '226010');
    const { result, rerender } = header({}, false);
    expect(getCurrentPosition).not.toHaveBeenCalled();
    rerender({ meSettled: true });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(isLocationAskPending()).toBe(false);
    expect(result.current.id).toBe('');

    await found();
    await waitFor(() => expect(result.current).toMatchObject({ id: 'loc-lko', zone: 'Gomti Nagar' }));
    expect(h.persist).toHaveBeenCalledWith({ variables: { locationId: 'loc-lko', zoneName: 'Gomti Nagar' } });
    expect(result.current.dialog.open).toBe(false);
  });

  it('replaces a city saved on an earlier visit', async () => {
    deviceIsIn('Lucknow');
    const { result } = header({ selected_location_id: 'loc-del' });
    expect(result.current.id).toBe('loc-del');
    await found();
    await waitFor(() => expect(result.current.id).toBe('loc-lko'));
  });

  it('keeps the saved city when it is refused', async () => {
    const { result } = header({ selected_location_id: 'loc-lko' });
    await refused();
    expect(result.current).toMatchObject({ id: 'loc-lko', dialog: { open: false } });
    expect(h.persist).not.toHaveBeenCalled();
    expect(logs.mWeb.warn).toHaveBeenCalled();
  });

  it('opens a blank picker when it is refused and there is no city of their own', async () => {
    const { result } = header();
    await refused();
    await waitFor(() => expect(result.current.dialog).toMatchObject({ open: true, draftLocationId: '' }));
    // Closing it unanswered still leaves the app with a city.
    expect(result.current.id).toBe('loc-del');
  });

  it('opens the picker somewhere Duncit is not', async () => {
    deviceIsIn('Leh');
    const { result } = header();
    await found();
    await waitFor(() => expect(result.current.dialog.open).toBe(true));
  });

  it('leaves a city picked by hand before the answer came', async () => {
    deviceIsIn('Lucknow');
    const { result } = header();
    act(() => {
      globalThis.dispatchEvent(new CustomEvent(APPLY_LOCATION_EVENT, { detail: { locationId: 'loc-del', zoneName: '' } }));
    });
    h.persist.mockClear();
    await found();
    expect(result.current.id).toBe('loc-del');
    expect(h.persist).not.toHaveBeenCalled();
  });

  it('is not asked on an ordinary visit', () => {
    sessionStorage.clear();
    const { result } = header();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(result.current.id).toBe('loc-del');
  });
});
