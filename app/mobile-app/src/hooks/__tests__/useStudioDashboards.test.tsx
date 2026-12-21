import { act, renderHook, waitFor } from '@testing-library/react-native';

import { graphqlRequest } from '@/services/graphql.client';
import { useEcommDashboard, useVenueDashboard } from '@/hooks/useStudioDashboards';
import { useSelectedVenueStore } from '@/stores/selected-venue.store';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
let mockRefresh: (() => void) | null = null;
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (load: () => void) => {
    mockRefresh = load;
  },
}));
const mockRequest = graphqlRequest as jest.Mock;

beforeEach(() => {
  mockRequest.mockReset();
  // The venue pick is shared app state; each test starts with none saved.
  useSelectedVenueStore.setState({ venueId: null, status: 'ready' });
});

describe('useVenueDashboard', () => {
  it('loads venues then the first venue’s pod dates', async () => {
    mockRequest
      .mockResolvedValueOnce({ myVenues: [{ id: 'v1', venue_name: 'Hall' }] })
      .mockResolvedValueOnce({ pods: [{ id: 'p1', pod_date_time: '2026-06-20T10:00:00Z' }] });
    const { result } = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.venues).toHaveLength(1);
    expect(result.current.podDates).toEqual(['2026-06-20T10:00:00Z']);
  });

  it('asks for the bookings again on pull-to-refresh', async () => {
    let bookings = [{ id: 'p1', pod_date_time: 'first' }];
    mockRequest.mockImplementation((_doc: unknown, vars?: { venue_id?: string }) =>
      Promise.resolve(
        vars?.venue_id ? { pods: bookings } : { myVenues: [{ id: 'v1', venue_name: 'Hall' }] },
      ),
    );
    const { result } = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(result.current.podDates).toEqual(['first']));
    bookings = [];
    act(() => mockRefresh?.());
    await waitFor(() => expect(result.current.podDates).toEqual([]));
  });

  it('opens on the saved venue and remembers a switch for the next screen', async () => {
    useSelectedVenueStore.setState({ venueId: 'v2', status: 'ready' });
    mockRequest.mockImplementation((_doc: unknown, vars?: { venue_id?: string }) =>
      Promise.resolve(
        vars?.venue_id
          ? { pods: [{ id: `p-${vars.venue_id}`, pod_date_time: `${vars.venue_id}-date` }] }
          : {
              myVenues: [
                { id: 'v1', venue_name: 'Hall' },
                { id: 'v2', venue_name: 'Turf' },
              ],
            },
      ),
    );
    const { result } = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(result.current.podDates).toEqual(['v2-date']));
    expect(result.current.venue?.venue_name).toBe('Turf');

    act(() => result.current.selectVenue('v1'));
    await waitFor(() => expect(result.current.podDates).toEqual(['v1-date']));
    expect(useSelectedVenueStore.getState().venueId).toBe('v1');
  });

  it('skips the pods query without venues and tolerates a pods failure', async () => {
    mockRequest.mockResolvedValueOnce({ myVenues: [] });
    const first = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    expect(mockRequest).toHaveBeenCalledTimes(1);

    mockRequest
      .mockResolvedValueOnce({ myVenues: [{ id: 'v1', venue_name: 'Hall' }] })
      .mockRejectedValueOnce(new Error('down'));
    const second = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(second.result.current.isLoading).toBe(false));
    expect(second.result.current.podDates).toEqual([]);
  });

  it('swallows a full load failure and ignores post-unmount resolutions', async () => {
    mockRequest.mockRejectedValueOnce(new Error('down'));
    const { result } = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.venues).toEqual([]);

    let resolve!: (value: unknown) => void;
    mockRequest.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { unmount } = renderHook(() => useVenueDashboard());
    unmount();
    await act(async () => {
      resolve({ myVenues: [] });
    });

    // Unmount between the venues and pods fetches — the pods result is dropped.
    let resolvePods!: (value: unknown) => void;
    mockRequest
      .mockResolvedValueOnce({ myVenues: [{ id: 'v1', venue_name: 'Hall' }] })
      .mockReturnValueOnce(
        new Promise((r) => {
          resolvePods = r;
        }),
      );
    const midway = renderHook(() => useVenueDashboard());
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(3));
    midway.unmount();
    await act(async () => {
      resolvePods({ pods: [] });
    });
  });
});

describe('useEcommDashboard', () => {
  it('loads the catalogue and swallows failures', async () => {
    mockRequest.mockResolvedValueOnce({ availablePodProducts: [{ id: 'p1' }] });
    const ok = renderHook(() => useEcommDashboard());
    await waitFor(() => expect(ok.result.current.isLoading).toBe(false));
    expect(ok.result.current.products).toHaveLength(1);

    mockRequest.mockRejectedValueOnce(new Error('down'));
    const bad = renderHook(() => useEcommDashboard());
    await waitFor(() => expect(bad.result.current.isLoading).toBe(false));
    expect(bad.result.current.products).toEqual([]);
  });

  it('skips the fetch entirely when disabled', () => {
    const { result } = renderHook(() => useEcommDashboard(false));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.products).toEqual([]);
  });
});
