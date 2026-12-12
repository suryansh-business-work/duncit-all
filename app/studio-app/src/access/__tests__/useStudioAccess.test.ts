import { act, renderHook, waitFor } from '@testing-library/react-native';

import { STUDIO_VARIANTS } from '@studio/variant/studioVariants';

import { resolveAccess, useStudioAccess } from '../useStudioAccess';

const VENUE = STUDIO_VARIANTS.venue;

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

describe('useStudioAccess — Venue Studio', () => {
  it('asks nothing while signed out', () => {
    const { result } = renderHook(() => useStudioAccess(null, VENUE));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.access).toBe('checking');
  });

  it('lets an account that owns a venue in', async () => {
    mockRequest.mockResolvedValue(venues(2));
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
    expect(result.current.access).toBe('checking');
    await waitFor(() => expect(result.current.access).toBe('owner'));
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), undefined, { auth: true });
  });

  it('lets a venue-owner role in before its venues have loaded', () => {
    mockMe = { me: { roles: ['VENUE_OWNER'] } };
    mockRequest.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
    expect(result.current.access).toBe('owner');
  });

  it('says no venue when the account has none and no role', async () => {
    mockRequest.mockResolvedValue(venues(0));
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
    await waitFor(() => expect(result.current.access).toBe('no-access'));
  });

  it('keeps checking until the profile has loaded', async () => {
    mockMe = undefined;
    mockRequest.mockResolvedValue(venues(0));
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
    await waitFor(() => expect(mockRequest).toHaveBeenCalled());
    expect(result.current.access).toBe('checking');
  });

  it('reports an error, logged, when the venues cannot be read', async () => {
    const error = new Error('offline');
    mockRequest.mockRejectedValue(error);
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
    await waitFor(() => expect(result.current.access).toBe('error'));
    expect(mockLogError).toHaveBeenCalledWith('studio-access', 'myVenues', { error });
  });

  it('reports an error when the profile cannot be read', async () => {
    mockMeError = new Error('me failed');
    mockRequest.mockResolvedValue(venues(0));
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
    await waitFor(() => expect(result.current.access).toBe('error'));
  });

  it('asks again on recheck, refetching the profile only when that failed', async () => {
    mockRequest.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(venues(1));
    const { result } = renderHook(() => useStudioAccess('t1', VENUE));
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
      ({ token }: { token: string | null }) => useStudioAccess(token, VENUE),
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
      ({ token }: { token: string | null }) => useStudioAccess(token, VENUE),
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

describe('useStudioAccess — the role-gated apps and Gig Jobs', () => {
  it.each([
    ['host', 'HOST'],
    ['club', 'CLUB_ADMIN'],
    ['brand', 'ECOMM_MANAGER'],
  ] as const)('lets a %s app in on its role alone, never asking for venues', (id, role) => {
    mockMe = { me: { roles: [role] } };
    const { result } = renderHook(() => useStudioAccess('t1', STUDIO_VARIANTS[id]));
    expect(result.current.access).toBe('owner');
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('turns away an account without the role, even one that owns a venue', () => {
    mockMe = { me: { roles: ['VENUE_OWNER'] } };
    const { result } = renderHook(() => useStudioAccess('t1', STUDIO_VARIANTS.host));
    expect(result.current.access).toBe('no-access');
  });

  it('keeps checking until the profile has loaded', () => {
    mockMe = undefined;
    const { result } = renderHook(() => useStudioAccess('t1', STUDIO_VARIANTS.club));
    expect(result.current.access).toBe('checking');
  });

  it('reports an error when the profile cannot be read', () => {
    mockMe = undefined;
    mockMeError = new Error('me failed');
    const { result } = renderHook(() => useStudioAccess('t1', STUDIO_VARIANTS.brand));
    expect(result.current.access).toBe('error');
  });

  it('lets every signed-in account into Gig Jobs, before the profile has even loaded', () => {
    mockMe = undefined;
    const { result } = renderHook(() => useStudioAccess('t1', STUDIO_VARIANTS.gig));
    expect(result.current.access).toBe('owner');
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('resolveAccess', () => {
  const facts = { roles: [] as string[], venueCount: null, failed: false };

  it('lets in on the role even while a check has failed', () => {
    expect(
      resolveAccess({
        ...facts,
        variant: STUDIO_VARIANTS.club,
        roles: ['CLUB_ADMIN'],
        failed: true,
      }),
    ).toBe('owner');
  });

  it('says no access once the roles are known and the venues are not needed', () => {
    expect(resolveAccess({ ...facts, variant: STUDIO_VARIANTS.brand })).toBe('no-access');
  });

  it('waits for the venue count only in Venue Studio', () => {
    expect(resolveAccess({ ...facts, variant: VENUE })).toBe('checking');
    expect(resolveAccess({ ...facts, variant: VENUE, venueCount: 0 })).toBe('no-access');
  });
});
