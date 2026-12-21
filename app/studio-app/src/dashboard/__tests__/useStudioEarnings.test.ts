import { act, renderHook, waitFor } from '@testing-library/react-native';

import { StudioClubKpisDocument, StudioVenueEventsDocument } from '../earnings/queries';
import { useStudioEarnings } from '../earnings/useStudioEarnings';
import { useClubKpis } from '../highlights/useClubKpis';
import { useVenueEvents } from '../highlights/useVenueEvents';
import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';

const mockRequest = jest.fn();
const mockWarn = jest.fn();
let mockRefresh: (() => void) | null = null;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@duncit/logs', () => ({
  logs: { mobileApp: { warn: (...args: unknown[]) => mockWarn(...args) } },
}));
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (load: () => void) => {
    mockRefresh = load;
  },
}));

const WINDOW: DashboardWindow = {
  from: '2026-09-01T00:00:00.000Z',
  to: '2026-11-30T23:59:59.999Z',
  days: { from: '2026-09-01', to: '2026-11-30' },
};
// The pod sections ask each bar for its pods; the brand chart for its orders.
const POD_BARS = [{ start: '2026-09-01', unit: 'MONTH' as const, earning: 1200, pods: 4 }];
const ORDER_BARS = [{ start: '2026-09-01', unit: 'MONTH' as const, earning: 900, orders: 3 }];
const section = { total_earning: 1200, number_of_pods: 4, trend: POD_BARS };
const dashboard = (part: Record<string, unknown>) => ({
  publicFinanceSettings: { currency_symbol: '₹' },
  partnerDashboard: part,
});

/** A request the test settles by hand, to check what an answer after unmount does. */
function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRefresh = null;
});

describe('useStudioEarnings', () => {
  it.each(['host', 'club'] as const)(
    '%s: asks for its own section only, over the window',
    async (studio) => {
      mockRequest.mockResolvedValue(dashboard({ [studio]: section }));
      const { result } = renderHook(() => useStudioEarnings(studio, WINDOW, null));
      await waitFor(() => expect(result.current.earnings).not.toBeNull());
      expect(mockRequest).toHaveBeenCalledWith(
        expect.anything(),
        {
          from: WINDOW.from,
          to: WINDOW.to,
          venue_id: null,
          venue: false,
          host: studio === 'host',
          club: studio === 'club',
        },
        { auth: true },
      );
      // The figure a section's bars were not asked for reads as none.
      expect(result.current.earnings).toEqual({
        currency: '₹',
        total: 1200,
        bars: [{ ...POD_BARS[0], orders: 0 }],
        pods: 4,
      });
      expect(result.current.failed).toBe(false);
    },
  );

  it('venue: waits for a venue, then asks for that venue only', async () => {
    mockRequest.mockResolvedValue(dashboard({ venue: section }));
    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => useStudioEarnings('venue', WINDOW, id),
      {
        initialProps: { id: null as string | null },
      },
    );
    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.earnings).toBeNull();
    rerender({ id: 'v1' });
    await waitFor(() => expect(result.current.earnings?.total).toBe(1200));
    expect(mockRequest.mock.calls[0][1]).toMatchObject({
      venue_id: 'v1',
      venue: true,
      host: false,
      club: false,
    });
  });

  it('reads a missing section as nothing earned', async () => {
    mockRequest.mockResolvedValue(dashboard({}));
    const { result } = renderHook(() => useStudioEarnings('host', WINDOW, null));
    await waitFor(() => expect(result.current.earnings).not.toBeNull());
    expect(result.current.earnings).toEqual({ currency: '₹', total: 0, bars: [], pods: 0 });
  });

  it('brand: reads net earnings, orders, items and gross sales', async () => {
    mockRequest.mockResolvedValue({
      publicFinanceSettings: { currency_symbol: '$' },
      partnerEcommStats: {
        net_earnings: 900,
        gross_revenue: 1000,
        total_orders: 7,
        total_items_sold: 11,
        trend: ORDER_BARS,
      },
    });
    const { result } = renderHook(() => useStudioEarnings('brand', WINDOW, null));
    await waitFor(() => expect(result.current.earnings).not.toBeNull());
    expect(mockRequest.mock.calls[0][1]).toEqual({ from: WINDOW.from, to: WINDOW.to });
    expect(result.current.earnings).toEqual({
      currency: '$',
      total: 900,
      bars: [{ ...ORDER_BARS[0], pods: 0 }],
      orders: 7,
      items: 11,
      gross: 1000,
    });
  });

  it('says it failed and logs why, then asks again on retry and on pull-to-refresh', async () => {
    const error = new Error('offline');
    mockRequest.mockRejectedValueOnce(error);
    const { result } = renderHook(() => useStudioEarnings('host', WINDOW, null));
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(mockWarn).toHaveBeenCalledWith('studio-dashboard', 'loadEarnings', {
      error,
      studio: 'host',
    });

    mockRequest.mockResolvedValue(dashboard({ host: section }));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.earnings?.total).toBe(1200));
    expect(result.current.failed).toBe(false);

    act(() => mockRefresh?.());
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(3));
  });

  it('drops an answer or a failure that arrives after the card has gone', async () => {
    const late = deferred();
    mockRequest.mockReturnValueOnce(late.promise);
    const first = renderHook(() => useStudioEarnings('host', WINDOW, null));
    first.unmount();
    await act(async () => late.resolve(dashboard({ host: section })));
    expect(first.result.current.earnings).toBeNull();

    const failing = deferred();
    mockRequest.mockReturnValueOnce(failing.promise);
    const second = renderHook(() => useStudioEarnings('host', WINDOW, null));
    second.unmount();
    await act(async () => failing.reject(new Error('late')));
    expect(second.result.current.failed).toBe(false);
    expect(mockWarn).toHaveBeenCalledTimes(1);
  });
});

describe('useClubKpis', () => {
  const kpis = { total_pods: 5, total_bookings: 40, fill_rate: 0.8, new_followers: 3 };

  it('asks for the admin’s clubs over the window, again on pull-to-refresh', async () => {
    mockRequest.mockResolvedValue({ clubAdminDashboard: { kpis } });
    const { result } = renderHook(() => useClubKpis(WINDOW));
    await waitFor(() => expect(result.current).toEqual(kpis));
    expect(mockRequest).toHaveBeenCalledWith(
      StudioClubKpisDocument,
      { from: WINDOW.from, to: WINDOW.to },
      { auth: true },
    );
    act(() => mockRefresh?.());
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));
  });

  it('stays empty and logs why when the figures cannot load', async () => {
    const error = new Error('denied');
    mockRequest.mockRejectedValue(error);
    const { result } = renderHook(() => useClubKpis(WINDOW));
    await waitFor(() =>
      expect(mockWarn).toHaveBeenCalledWith('studio-dashboard', 'loadClubKpis', { error }),
    );
    expect(result.current).toBeNull();
  });

  it('drops an answer that arrives after the block has gone', async () => {
    const late = deferred();
    mockRequest.mockReturnValueOnce(late.promise);
    const { result, unmount } = renderHook(() => useClubKpis(WINDOW));
    unmount();
    await act(async () => late.resolve({ clubAdminDashboard: { kpis } }));
    expect(result.current).toBeNull();
  });
});

describe('useVenueEvents', () => {
  const events = { events_conducted: 2, upcoming: 1, ongoing: 0 };

  it('asks for the picked venue, again on pull-to-refresh, and again for another venue', async () => {
    mockRequest.mockResolvedValue({ venuePodsSummary: events });
    const { result, rerender } = renderHook(({ id }: { id: string }) => useVenueEvents(id), {
      initialProps: { id: 'v1' },
    });
    await waitFor(() => expect(result.current).toEqual(events));
    expect(mockRequest).toHaveBeenCalledWith(
      StudioVenueEventsDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
    act(() => mockRefresh?.());
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));

    // Another venue never shows the last one's figures while it loads.
    const next = deferred();
    mockRequest.mockReturnValueOnce(next.promise);
    rerender({ id: 'v2' });
    expect(result.current).toBeNull();
    await act(async () => next.resolve({ venuePodsSummary: { ...events, upcoming: 9 } }));
    expect(result.current).toEqual({ ...events, upcoming: 9 });
  });

  it('asks for nothing before a venue is picked', () => {
    const { result } = renderHook(() => useVenueEvents(null));
    expect(result.current).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('stays empty and logs why when the figures cannot load', async () => {
    const error = new Error('denied');
    mockRequest.mockRejectedValue(error);
    const { result } = renderHook(() => useVenueEvents('v1'));
    await waitFor(() =>
      expect(mockWarn).toHaveBeenCalledWith('studio-dashboard', 'loadVenueEvents', { error }),
    );
    expect(result.current).toBeNull();
  });

  it('drops an answer that arrives after the block has gone', async () => {
    const late = deferred();
    mockRequest.mockReturnValueOnce(late.promise);
    const { result, unmount } = renderHook(() => useVenueEvents('v1'));
    unmount();
    await act(async () => late.resolve({ venuePodsSummary: events }));
    expect(result.current).toBeNull();
  });
});
