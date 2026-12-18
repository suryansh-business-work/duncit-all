import { act, renderHook } from '@testing-library/react-native';

import * as venuesModule from '@/hooks/useMyVenues';
import { SESSION } from '@studio/venueSmart/device/__fixtures__/device';
import { useDeviceSessionStore } from '@studio/venueSmart/device/deviceSession.store';

const OWNER = {
  venues: [{ id: 'v9', name: 'Owner Cafe' }],
  venue: { id: 'v9', name: 'Owner Cafe' },
  venueId: 'v9',
  selectVenue: jest.fn(),
  isLoading: false,
  error: null,
};
const mockOwnerVenues = jest.fn(() => OWNER);
const mockVenueList = jest.fn();
jest.mock('../../../../mobile-app/src/hooks/useMyVenues', () => ({
  useMyVenues: () => mockOwnerVenues(),
  useVenueList: (...args: unknown[]) => mockVenueList(...args),
}));

const { useMyVenues } = venuesModule;
const INITIAL = useDeviceSessionStore.getState();

beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockOwnerVenues.mockClear();
});

it('answers an owner with the member hook, unchanged', () => {
  const { result } = renderHook(() => useMyVenues());
  expect(result.current).toBe(OWNER);
});

it('answers a paired device with its one venue, asking the server nothing', () => {
  useDeviceSessionStore.setState({ session: SESSION });
  const { result } = renderHook(() => useMyVenues());
  expect(result.current).toEqual({
    venues: [],
    venue: null,
    venueId: 'v1',
    selectVenue: expect.any(Function),
    isLoading: false,
    error: null,
  });
  expect(result.current.selectVenue('v2')).toBeUndefined();
  expect(result.current.venueId).toBe('v1');
  expect(mockOwnerVenues).not.toHaveBeenCalled();
});

it('reads no venue once the session has gone, until the screen is swapped', () => {
  useDeviceSessionStore.setState({ session: SESSION });
  const { result } = renderHook(() => useMyVenues());
  act(() => useDeviceSessionStore.setState({ session: null }));
  expect(result.current.venueId).toBeNull();
  expect(mockOwnerVenues).not.toHaveBeenCalled();
});

it('keeps an owner screen on the owner hook for its whole life', () => {
  const { result } = renderHook(() => useMyVenues());
  act(() => useDeviceSessionStore.setState({ session: SESSION }));
  expect(result.current).toBe(OWNER);
});

it('passes the member venue list hook through', () => {
  const fetchVenues = jest.fn();
  mockVenueList.mockReturnValue('list');
  expect(venuesModule.useVenueList(fetchVenues)).toBe('list');
  expect(mockVenueList).toHaveBeenCalledWith(fetchVenues);
});
