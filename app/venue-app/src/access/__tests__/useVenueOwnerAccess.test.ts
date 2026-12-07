import { act, renderHook, waitFor } from '@testing-library/react-native';

import { VENUE_OWNER_ROLE, useVenueOwnerAccess } from '../useVenueOwnerAccess';

type Me = { me?: { roles?: string[] } } | undefined;
let mockMe: Me;
let mockMeError: Error | null;
const mockRequest = jest.fn();
const mockRefetch = jest.fn(() => Promise.resolve());
const mockStore = { error: null as Error | null, refetch: mockRefetch };
const mockLogError = jest.fn();

jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: mockMe, error: mockMeError }) }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/stores/me.store', () => ({ useMeStore: { getState: () => mockStore } }));
jest.mock('@duncit/logs', () => ({
  logs: { mobileApp: { error: (...args: unknown[]) => mockLogError(...args) } },
}));

const venues = (n: number) => ({
  myVenues: Array.from({ length: n }, (_, i) => ({ _id: `v${i}` })),
});

beforeEach(() => {
  mockMe = { me: { roles: [] } };
  mockMeError = null;
  mockStore.error = null;
  mockRequest.mockReset();
  mockRefetch.mockClear();
  mockLogError.mockClear();
});

describe('useVenueOwnerAccess', () => {
  it('asks nothing while signed out', () => {
    const { result } = renderHook(() => useVenueOwnerAccess(null));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.access).toBe('checking');
  });

  it('lets an account that owns a venue in', async () => {
    mockRequest.mockResolvedValue(venues(2));
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    expect(result.current.access).toBe('checking');
    await waitFor(() => expect(result.current.access).toBe('owner'));
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), undefined, { auth: true });
  });

  it('lets a venue-owner role in before its venues have loaded', () => {
    mockMe = { me: { roles: [VENUE_OWNER_ROLE] } };
    mockRequest.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    expect(result.current.access).toBe('owner');
  });

  it('says no venue when the account has none and no role', async () => {
    mockRequest.mockResolvedValue(venues(0));
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    await waitFor(() => expect(result.current.access).toBe('no-venue'));
  });

  it('keeps checking until the profile has loaded', async () => {
    mockMe = undefined;
    mockRequest.mockResolvedValue(venues(0));
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    await waitFor(() => expect(mockRequest).toHaveBeenCalled());
    expect(result.current.access).toBe('checking');
  });

  it('reports an error, logged, when the venues cannot be read', async () => {
    const error = new Error('offline');
    mockRequest.mockRejectedValue(error);
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    await waitFor(() => expect(result.current.access).toBe('error'));
    expect(mockLogError).toHaveBeenCalledWith('venue-owner-access', 'myVenues', { error });
  });

  it('reports an error when the profile cannot be read', async () => {
    mockMeError = new Error('me failed');
    mockRequest.mockResolvedValue(venues(0));
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    await waitFor(() => expect(result.current.access).toBe('error'));
  });

  it('asks again on recheck, refetching the profile only when that failed', async () => {
    mockRequest.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(venues(1));
    const { result } = renderHook(() => useVenueOwnerAccess('t1'));
    await waitFor(() => expect(result.current.access).toBe('error'));

    act(() => result.current.recheck());
    await waitFor(() => expect(result.current.access).toBe('owner'));
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRefetch).not.toHaveBeenCalled();

    mockStore.error = new Error('me failed');
    act(() => result.current.recheck());
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('forgets the last answer when the session changes', async () => {
    mockRequest.mockResolvedValueOnce(venues(1));
    const { result, rerender } = renderHook(
      ({ token }: { token: string | null }) => useVenueOwnerAccess(token),
      {
        initialProps: { token: 't1' },
      },
    );
    await waitFor(() => expect(result.current.access).toBe('owner'));

    mockRequest.mockReturnValue(new Promise(() => undefined));
    rerender({ token: 't2' });
    expect(result.current.access).toBe('checking');
  });

  it('ignores an answer that lands after the session ended', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    let reject: (e: unknown) => void = () => undefined;
    mockRequest
      .mockReturnValueOnce(new Promise((r) => (resolve = r)))
      .mockReturnValueOnce(new Promise((_, j) => (reject = j)));
    const { result, rerender } = renderHook(
      ({ token }: { token: string | null }) => useVenueOwnerAccess(token),
      {
        initialProps: { token: 't1' },
      },
    );
    rerender({ token: 't2' });
    rerender({ token: null });
    await act(async () => {
      resolve(venues(3));
      reject(new Error('late'));
    });
    expect(result.current.access).toBe('checking');
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });
});
