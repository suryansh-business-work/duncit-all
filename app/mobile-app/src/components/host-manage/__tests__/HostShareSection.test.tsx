import type React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { HostShareSection } from '@/components/host-manage/HostShareSection';
import { renderWithProviders } from '@/utils/test-utils';

type ShareProps = React.ComponentProps<typeof HostShareSection>;

// The section refetches whenever the screen regains focus — capture the
// listener so tests can fire it like the navigator would.
const focusListeners: (() => void)[] = [];
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    addListener: (_event: string, cb: () => void) => {
      focusListeners.push(cb);
      return () => undefined;
    },
  }),
}));

const withBreakdown = {
  id: 'r1',
  pod_title: 'Cafe jam',
  status: 'APPROVED',
  amount_requested: 861,
  approved_amount: 800,
  breakdown: {
    collected_total: 5000,
    venue_bill: 1500,
    gst_pct: 18,
    gst_amount: 630,
    duncit_pct: 70,
    duncit_amount: 2009,
    payout_pct: 30,
    payout_amount: 861,
    version: 1,
    share_amount: 0,
    commission_pct: 0,
    commission_amount: 0,
  },
};
const withoutBreakdown = {
  id: 'r2',
  pod_title: 'Online jam',
  status: 'WEIRD',
  amount_requested: 400,
  approved_amount: null,
  breakdown: null,
};
// Pending: not yet approved, so the payout falls back to the breakdown's amount.
const pendingPayout = {
  id: 'r3',
  pod_title: 'Pending jam',
  status: 'PENDING',
  amount_requested: 999,
  approved_amount: null,
  breakdown: {
    collected_total: 3000,
    venue_bill: 0,
    gst_pct: 18,
    gst_amount: 100,
    duncit_pct: 50,
    duncit_amount: 200,
    payout_pct: 50,
    payout_amount: 700,
    version: 1,
    share_amount: 0,
    commission_pct: 0,
    commission_amount: 0,
  },
};
// v2 waterfall payout: the host's pool remainder minus Duncit commission.
const waterfallPayout = {
  id: 'r4',
  pod_title: 'Waterfall jam',
  status: 'APPROVED',
  amount_requested: 454.58,
  approved_amount: 454.58,
  breakdown: {
    collected_total: 1000,
    venue_bill: 0,
    gst_pct: 18,
    gst_amount: 152.54,
    duncit_pct: 0,
    duncit_amount: 0,
    payout_pct: 0,
    payout_amount: 454.58,
    version: 2,
    share_amount: 505.09,
    commission_pct: 10,
    commission_amount: 50.51,
  },
};

// Free pod: nothing collected, nothing payable.
const zeroPayout = {
  id: 'r5',
  pod_title: 'Free jam',
  status: 'PENDING',
  amount_requested: 0,
  approved_amount: null,
  breakdown: null,
};

const api = (over: Record<string, unknown> = {}) => ({
  payouts: [withBreakdown, withoutBreakdown, pendingPayout, waterfallPayout, zeroPayout],
  symbol: '₹',
  isLoading: false,
  error: null,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  focusListeners.length = 0;
});

describe('HostShareSection', () => {
  it('shows the loading state', () => {
    renderWithProviders(
      <HostShareSection {...(api({ payouts: [], isLoading: true }) as unknown as ShareProps)} />,
    );
    expect(screen.getByTestId('host-share-loading')).toBeOnTheScreen();
  });

  it('shows the empty state only when the load actually succeeded', () => {
    renderWithProviders(<HostShareSection {...(api({ payouts: [] }) as unknown as ShareProps)} />);
    expect(screen.getByTestId('host-share-empty')).toBeOnTheScreen();
  });

  // A network failure used to render the empty copy — telling a host with
  // completed pods that they had none.
  it('shows the error instead of the empty copy when the load failed', () => {
    renderWithProviders(
      <HostShareSection {...(api({ payouts: [], error: 'down' }) as unknown as ShareProps)} />,
    );
    expect(screen.getByTestId('host-share-error')).toHaveTextContent('down');
    expect(screen.queryByTestId('host-share-empty')).toBeNull();
  });

  it('refetches whenever the screen regains focus', () => {
    const props = api({ payouts: [] });
    renderWithProviders(<HostShareSection {...(props as unknown as ShareProps)} />);
    expect(focusListeners).toHaveLength(1);
    focusListeners[0]?.();
    expect(props.refetch).toHaveBeenCalledTimes(1);
  });

  it('renders payouts with and without a breakdown', () => {
    renderWithProviders(<HostShareSection {...(api() as unknown as ShareProps)} />);
    // Only the newest payout starts open; the rest unfold on a tap.
    expect(screen.queryByText('Your amount')).toBeNull();
    for (const id of ['r2', 'r3', 'r4', 'r5']) {
      fireEvent.press(screen.getByTestId(`host-share-row-${id}-toggle`));
    }
    // Approved payout uses approved_amount and shows the breakdown lines.
    expect(screen.getAllByText('₹800.00').length).toBeGreaterThan(1);
    expect(screen.getByText('Duncit Taken (70%)')).toBeOnTheScreen();
    expect(screen.getAllByText('Your Commission (30%)').length).toBeGreaterThan(0);
    // Breakdown-less payout falls back to amount_requested and a bare label.
    expect(screen.getAllByText('₹400.00').length).toBeGreaterThan(1);
    expect(screen.getAllByText('Your Commission')).toHaveLength(4);
    expect(screen.getAllByText('APPROVED')).toHaveLength(2);
    expect(screen.getByText('WEIRD')).toBeOnTheScreen();
    // Pending payout (no approved amount) shows the breakdown's payout amount.
    expect(screen.getAllByText('₹700.00').length).toBeGreaterThan(1);
    // v2 payout renders "your amount − commission = payout", in mWeb's words.
    expect(screen.getByText('Your amount')).toBeOnTheScreen();
    expect(screen.getByText('₹505.09')).toBeOnTheScreen();
    expect(screen.getByText('− Commission (10%)')).toBeOnTheScreen();
    expect(screen.getByText('₹50.51')).toBeOnTheScreen();
    expect(screen.getAllByText('Payout').length).toBeGreaterThan(1);
    expect(screen.getAllByText('₹454.58').length).toBeGreaterThan(1);
    // Zero-amount payout + the pending payout's zero venue bill render as ₹0.00.
    expect(screen.getAllByText('₹0.00')).toHaveLength(3);
  });

  it('folds the open payout away again', () => {
    renderWithProviders(<HostShareSection {...(api() as unknown as ShareProps)} />);
    const toggle = screen.getByTestId('host-share-row-r1-toggle');
    expect(screen.getByText('Duncit Taken (70%)')).toBeOnTheScreen();
    fireEvent.press(toggle);
    expect(screen.queryByText('Duncit Taken (70%)')).toBeNull();
  });
});
