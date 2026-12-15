import { describe, expect, it, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { PodFinancePage, PodFinanceDetailPage } from '../../src/pages/finance/pod-finance-page';
import SettlementStatusChip, { FrozenBadge } from '../../src/pages/finance/pod-finance-page/SettlementStatusChip';
import { resetTableControls, tableControls } from './mocks/table';
import { renderWithProviders } from '../testkit';
import {
  makePodBreakdown,
  makeWaterfall,
  podBreakdownLoadingMock,
  podBreakdownMock,
  podFinanceReleasesMock,
} from '../mocks/pod-finance.mock';

beforeEach(() => {
  resetTableControls();
});

describe('SettlementStatusChip', () => {
  it('labels each status and falls back for an unknown one', () => {
    const { rerender } = renderWithProviders(<SettlementStatusChip status={'LIVE' as never} />);
    expect(screen.getByText('Live')).toBeInTheDocument();
    rerender(<SettlementStatusChip status={'PENDING_APPROVAL' as never} />);
    expect(screen.getByText('Pending Approval')).toBeInTheDocument();
    rerender(<SettlementStatusChip status={'SETTLED' as never} />);
    expect(screen.getByText('Settled')).toBeInTheDocument();
    rerender(<SettlementStatusChip status={'WEIRD' as never} />);
    expect(screen.getByText('WEIRD')).toBeInTheDocument();
    rerender(<FrozenBadge />);
    expect(screen.getByText('Frozen snapshot')).toBeInTheDocument();
  });
});

describe('PodFinancePage', () => {
  it('groups releases into rows and navigates to a pod', async () => {
    renderWithProviders(<PodFinancePage />, {
      path: '/',
      mocks: [podFinanceReleasesMock()],
      extra: <Route path="/pod-finance/:podId" element={<div data-testid="detail-probe">detail</div>} />,
    });
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());
    expect(screen.getByText('Beta')).toBeInTheDocument();
    fireEvent.click(screen.getAllByTestId('row-open')[0]);
    expect(screen.getByTestId('detail-probe')).toBeInTheDocument();
  });

  it('searches the grouped pods by title', async () => {
    tableControls.queries = [{ ...tableControls.queries[0], search: 'beta' }];
    renderWithProviders(<PodFinancePage />, { path: '/', mocks: [podFinanceReleasesMock()] });
    await waitFor(() => expect(screen.getByText('Beta')).toBeInTheDocument());
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('table-row')).toHaveLength(1);
  });

  it('sorts the grouped pods by what they requested, largest first', async () => {
    tableControls.queries = [{ ...tableControls.queries[0], sortBy: 'requested_total', sortDir: 'desc' }];
    renderWithProviders(<PodFinancePage />, { path: '/', mocks: [podFinanceReleasesMock()] });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    const [first, second] = screen.getAllByTestId('table-row');
    expect(within(first).getByText('Alpha')).toBeInTheDocument();
    expect(within(first).getByTestId('cell-requested_total')).toHaveTextContent('₹150.00');
    expect(within(first).getByTestId('cell-status_counts')).toHaveTextContent('1 PENDING');
    expect(within(first).getByTestId('cell-status_counts')).toHaveTextContent('1 APPROVED');
    // A release stamped with an unreadable date shows a dash, not "Invalid Date".
    expect(within(second).getByTestId('cell-last_requested_at')).toHaveTextContent('—');
  });

  it('renders an empty table when the query returns no data', async () => {
    renderWithProviders(<PodFinancePage />, { path: '/', mocks: [podFinanceReleasesMock(null, null)] });
    await waitFor(() => expect(screen.getByText('No pods with payment activity yet.')).toBeInTheDocument());
  });
});

describe('PodFinanceDetailPage', () => {
  const mount = (mock: ReturnType<typeof podBreakdownMock>) =>
    renderWithProviders(<PodFinanceDetailPage />, {
      path: '/pod-finance/:podId',
      entry: '/pod-finance/pod1',
      mocks: [mock],
      extra: <Route path="/pod-finance" element={<div data-testid="list-probe">list</div>} />,
    });

  it('shows the loading guard', () => {
    mount(podBreakdownLoadingMock());
    expect(screen.getByTestId('qg-loading')).toBeInTheDocument();
  });

  it('renders a venue pod waterfall (frozen, completed) and navigates back', async () => {
    mount(podBreakdownMock());
    expect(await screen.findByRole('heading', { name: 'Yoga' })).toBeInTheDocument();
    expect(screen.getByText('Frozen snapshot')).toBeInTheDocument();
    // The shared five-way split, host first: fee 42 + host commission 40 +
    // venue commission 40 = 122 to Duncit, and GST 150 in the govt row.
    expect(screen.getByRole('button', { name: 'Host Earning' })).toBeInTheDocument();
    expect(screen.getByText('₹368.00')).toBeInTheDocument();
    expect(screen.getByText('₹360.00')).toBeInTheDocument();
    expect(screen.getByText('₹122.00')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('earnings-split-govt')).getByText('₹150.00'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('earnings-split-reconcile-warning')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back to pod finance/i }));
    expect(screen.getByTestId('list-probe')).toBeInTheDocument();
  });

  it('renders a pod without a venue (nil venue take, not frozen, not completed)', async () => {
    mount(
      podBreakdownMock(
        makePodBreakdown({
          has_venue: false,
          frozen: false,
          completed_at: null,
          settlement_status: 'LIVE',
          waterfall: makeWaterfall({
            venue_amount: 0,
            venue_commission_amount: 0,
            venue_receives: 0,
            host_amount: 808,
            host_commission_amount: 80.8,
            host_receives: 727.2,
          }),
        }),
      ),
    );
    await screen.findByRole('heading', { name: 'Yoga' });
    expect(screen.getAllByText('₹0.00')).toHaveLength(2); // venue + club admin
    expect(screen.getByText('₹727.20')).toBeInTheDocument();
    expect(screen.queryByText('Frozen snapshot')).not.toBeInTheDocument();
  });

  it('says the coins spent are inside the collected total and paid for by Duncit', async () => {
    mount(podBreakdownMock(makePodBreakdown({ coins_redeemed_total: 200, coins_converted_total: 150, coins_earned_total: 12 })));
    await screen.findByRole('heading', { name: 'Yoga' });
    // 200 spent, 50 of it refunded on a backout: 150 still counts as money.
    expect(
      screen.getByText('Duncit Coins · 200 spent on these bookings, ₹150.00 of it inside the collected total and paid by Duncit · 12 earned back by buyers'),
    ).toBeInTheDocument();
  });

  it('leaves the coin line out when no booking spent or earned a coin', async () => {
    mount(podBreakdownMock());
    await screen.findByRole('heading', { name: 'Yoga' });
    expect(screen.queryByText(/^Duncit Coins ·/)).not.toBeInTheDocument();
  });

  it('renders nothing when the breakdown is not found', async () => {
    mount(podBreakdownMock(null));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /back to pod finance/i })).not.toBeInTheDocument(),
    );
  });
});
