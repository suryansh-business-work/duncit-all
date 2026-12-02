import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { AUTO_POD_ACTION_COUNTS } from '@duncit/auto-pods';
import { useAutoPodsWaiting } from './useAutoPodsWaiting';
import { WAITING_BADGE_LABEL_KEY } from './useVenueRequestsWaiting';

const counts = (venue: number, host: number, club: number): MockedResponse => ({
  request: { query: AUTO_POD_ACTION_COUNTS },
  result: { data: { myAutoPodActionCounts: { __typename: 'AutoPodActionCounts', venue, host, club } } },
});

const wrapperWith =
  (mocks: MockedResponse[]) =>
  ({ children }: Readonly<{ children: ReactNode }>) => <MockedProvider mocks={mocks}>{children}</MockedProvider>;

describe('useAutoPodsWaiting', () => {
  it('counts the offers waiting in the studio that is open', async () => {
    const { result } = renderHook(() => useAutoPodsWaiting('HOST', true), { wrapper: wrapperWith([counts(1, 3, 2)]) });
    await waitFor(() => expect(result.current).toEqual({ count: 3, labelKey: WAITING_BADGE_LABEL_KEY }));
  });

  it('reads the venue and club counts for those studios', async () => {
    const venue = renderHook(() => useAutoPodsWaiting('VENUE', true), { wrapper: wrapperWith([counts(4, 0, 0)]) });
    await waitFor(() => expect(venue.result.current?.count).toBe(4));
    const club = renderHook(() => useAutoPodsWaiting('CLUB', true), { wrapper: wrapperWith([counts(0, 0, 5)]) });
    await waitFor(() => expect(club.result.current?.count).toBe(5));
  });

  it('shows no badge when nothing waits', async () => {
    const served = vi.fn(() => ({ data: { myAutoPodActionCounts: { __typename: 'AutoPodActionCounts', venue: 0, host: 0, club: 0 } } }));
    const mocks: MockedResponse[] = [{ request: { query: AUTO_POD_ACTION_COUNTS }, result: served }];
    const { result } = renderHook(() => useAutoPodsWaiting('HOST', true), { wrapper: wrapperWith(mocks) });
    await waitFor(() => expect(served).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });

  it('reads nothing while the flag is off, in the Brand Studio, or outside a studio', () => {
    // No mock is given, so a request here would fail the test with an unmatched query.
    for (const [mode, enabled] of [['HOST', false], ['ECOMM', true], [undefined, true]] as const) {
      const { result } = renderHook(() => useAutoPodsWaiting(mode, enabled), { wrapper: wrapperWith([]) });
      expect(result.current).toBeNull();
    }
  });
});
