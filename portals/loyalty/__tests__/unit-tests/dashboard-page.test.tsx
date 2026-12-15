/**
 * Loyalty > Overview — the console's home: what Duncit owes in rewards across
 * coins, virtual and printed gift cards, how referrals convert, the plain-words
 * insights, and each book's month-by-month chart.
 *
 * jsdom has no canvas, so the charts are probes that show what each page hands
 * chart.js: labels, series and the tooltip line.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import DashboardPage from '../../src/pages/dashboard/DashboardPage';
import { renderWithProviders } from '../testkit';
import { dashboardLayoutMock } from '../mocks/dashboard-layout.mock';
import { coinStatsErrorMock, coinStatsMock, makeCoinStats } from '../mocks/coin.mock';
import { giftCardStatsMock } from '../mocks/gift-card.mock';
import { physicalStatsMock } from '../mocks/physical.mock';
import { referralStatsMock } from '../mocks/referral.mock';
import { conversionStatsErrorMock, conversionStatsMock } from '../mocks/payout-conversion.mock';

interface ChartData {
  labels: string[];
  datasets: { label?: string; data: number[] }[];
}
interface DoughnutOptions {
  plugins: { tooltip: { callbacks?: { label: (item: { label: string; raw: number }) => string } } };
}

vi.mock('react-chartjs-2', () => ({
  Bar: ({ data, 'aria-label': name }: { data: ChartData; 'aria-label': string }) => (
    <div data-testid={`bar-${name}`}>{data.labels.join(' | ')}</div>
  ),
  Doughnut: ({ data, options, 'aria-label': name }: { data: ChartData; options: DoughnutOptions; 'aria-label': string }) => (
    <div data-testid={`doughnut-${name}`}>
      <span data-testid="doughnut-labels">{data.labels.join(' | ')}</span>
      <span data-testid="doughnut-values">{data.datasets[0].data.join(',')}</span>
      <span data-testid="doughnut-tooltip">
        {options.plugins.tooltip.callbacks?.label({ label: data.labels[1], raw: data.datasets[0].data[1] })}
      </span>
    </div>
  ),
}));

const tile = (label: string) =>
  screen.getAllByTestId('stat-card').find((card) => within(card).queryByText(label)) as HTMLElement;
const tileValue = (label: string) => within(tile(label)).getByTestId('stat-value');

const allBooks = (months: number) => [
  coinStatsMock(months),
  giftCardStatsMock(months),
  physicalStatsMock(months),
  referralStatsMock(months),
  conversionStatsMock(),
];

describe('Loyalty DashboardPage', () => {
  it('adds the three books into the rewards owed and shows every headline number', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [...allBooks(12), dashboardLayoutMock('loyalty.home')] });

    expect(await screen.findByRole('heading', { name: 'Loyalty overview' })).toBeInTheDocument();
    // 3,800 coins held + ₹19,000 virtual value + 4,40,000 printed coins.
    await waitFor(() => expect(tileValue('Total rewards owed')).toHaveTextContent('₹4,62,800'));
    expect(within(tile('Total rewards owed')).getByTestId('stat-hint')).toHaveTextContent(
      'Coins held + virtual card value + printed coins',
    );
    await waitFor(() => expect(tileValue('Coins members hold')).toHaveTextContent('3,800'));
    expect(tileValue('Virtual card value not yet redeemed')).toHaveTextContent('₹19,000');
    expect(tileValue('Printed coins not yet redeemed')).toHaveTextContent('4,40,000');
    expect(tileValue('Members holding coins')).toHaveTextContent('17');
    await waitFor(() => expect(tileValue('Members who joined with a code')).toHaveTextContent('64'));
    expect(tileValue('Referral conversion')).toHaveTextContent('46.9%');
    expect(tileValue('Referred members yet to pay')).toHaveTextContent('34');
  });

  it('shows where the rewards owed sit, with the tooltip in the console currency', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [...allBooks(12), dashboardLayoutMock('loyalty.home')] });

    const chart = await screen.findByTestId('doughnut-Where the rewards owed sit');
    await waitFor(() => expect(within(chart).getByTestId('doughnut-values')).toHaveTextContent('3800,19000,440000'));
    expect(within(chart).getByTestId('doughnut-labels')).toHaveTextContent(
      'Coins members hold | Virtual card value not yet redeemed | Printed coins not yet redeemed',
    );
    expect(within(chart).getByTestId('doughnut-tooltip')).toHaveTextContent(
      'Virtual card value not yet redeemed: ₹19,000',
    );
  });

  it('reads the numbers out as insights, with what needs a look first', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [...allBooks(12), dashboardLayoutMock('loyalty.home')] });

    await waitFor(() => expect(screen.getByTestId('insight-referral-payouts')).toBeInTheDocument());
    const lines = screen.getAllByTestId(/^insight-/).map((line) => line.dataset.testid);
    expect(lines[0]).toBe('insight-referral-payouts');
    expect(screen.getByTestId('insight-referral-payouts')).toHaveTextContent(
      '4 referrals did not credit both sides their coins — check Refer & Earn › Referrals.',
    );
    expect(screen.getByTestId('insight-liability-coins')).toHaveTextContent(
      'Coins members hold make up 0.8% of everything Duncit owes in rewards.',
    );
    expect(screen.getByTestId('insight-coin-window')).toHaveTextContent(
      'In the last 12 months members earned 2,000 coins and spent 450.',
    );
    expect(screen.getByTestId('insight-virtual-redeemed')).toHaveTextContent(
      '41.7% of the virtual gift card value sold has been redeemed; ₹19,000 is still unredeemed.',
    );
  });

  it('re-reads every book for the period picked', async () => {
    renderWithProviders(<DashboardPage />, {
      mocks: [
        ...allBooks(12),
        coinStatsMock(6, makeCoinStats({ holders_count: 9, monthly: [] })),
        giftCardStatsMock(6),
        physicalStatsMock(6),
        referralStatsMock(6),
        dashboardLayoutMock('loyalty.home'),
      ],
    });
    await waitFor(() => expect(tileValue('Members holding coins')).toHaveTextContent('17'));

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Last 6 months' }));

    await waitFor(() => expect(tileValue('Members holding coins')).toHaveTextContent('9'));
    expect(screen.getByTestId('insight-coin-window')).toHaveTextContent(
      'In the last 6 months members earned 0 coins and spent 0.',
    );
  });

  it('says a book could not be read and leaves its numbers and the total blank, not zero', async () => {
    renderWithProviders(<DashboardPage />, {
      mocks: [
        coinStatsErrorMock(12),
        giftCardStatsMock(12),
        physicalStatsMock(12),
        referralStatsMock(12),
        conversionStatsMock(),
        dashboardLayoutMock('loyalty.home'),
      ],
    });

    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    await waitFor(() => expect(tileValue('Virtual card value not yet redeemed')).toHaveTextContent('₹19,000'));
    expect(tileValue('Total rewards owed')).toHaveTextContent('—');
    expect(tileValue('Coins members hold')).toHaveTextContent('—');
    expect(tileValue('Members holding coins')).toHaveTextContent('—');
    // With no coin book there is no share of the liability to read out.
    expect(screen.queryByTestId('insight-liability-coins')).not.toBeInTheDocument();
    expect(screen.queryByTestId('insight-coin-window')).not.toBeInTheDocument();
  });

  it('shows the coins Duncit paid into pod payouts and opens the conversions from the tile and the header', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [...allBooks(12), dashboardLayoutMock('loyalty.home')] });

    await waitFor(() => expect(tileValue('Coins Duncit paid into payouts')).toHaveTextContent('₹2,500'));
    expect(within(tile('Coins Duncit paid into payouts')).getByTestId('stat-hint')).toHaveTextContent('₹750 more waiting on Finance');
    expect(screen.getByTestId('loyalty-view-conversions')).toHaveAttribute('href', '/duncit-coin/payout-conversions');
    expect(screen.getByTestId('loyalty-view-conversions')).toHaveTextContent('Payout conversions');
    expect(screen.queryByText('This could not be loaded. Please try again.')).not.toBeInTheDocument();
  });

  it('leaves the conversions tile blank and says so when its totals cannot be read', async () => {
    renderWithProviders(<DashboardPage />, {
      mocks: [
        coinStatsMock(12),
        giftCardStatsMock(12),
        physicalStatsMock(12),
        referralStatsMock(12),
        conversionStatsErrorMock(),
        dashboardLayoutMock('loyalty.home'),
      ],
    });

    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    await waitFor(() => expect(tileValue('Coins members hold')).toHaveTextContent('3,800'));
    expect(tileValue('Coins Duncit paid into payouts')).toHaveTextContent('—');
    expect(within(tile('Coins Duncit paid into payouts')).queryByTestId('stat-hint')).not.toBeInTheDocument();
  });
});
