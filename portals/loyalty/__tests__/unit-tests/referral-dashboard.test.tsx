/**
 * Loyalty > Refer & Earn > Dashboard — codes handed out, who joined with one,
 * who has paid since, what it cost in coins and the top referrers.
 *
 * jsdom has no canvas, so Bar and Doughnut are probes that show what the page
 * hands chart.js: the labels, each series, and the tooltip line a slice reads.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ReferralDashboardPage } from '../../src/pages/referrals';
import { renderWithProviders } from '../testkit';
import { dashboardLayoutMock } from '../mocks/dashboard-layout.mock';
import {
  makeReferralStats,
  referralStatsErrorMock,
  referralStatsMock,
} from '../mocks/referral.mock';

interface ChartData {
  labels: string[];
  datasets: { label?: string; data: number[] }[];
}
interface DoughnutOptions {
  plugins: { tooltip: { callbacks?: { label: (item: { label: string; raw: number }) => string } } };
}

vi.mock('react-chartjs-2', () => ({
  Bar: ({ data, 'aria-label': name }: { data: ChartData; 'aria-label': string }) => (
    <div data-testid={`bar-${name}`}>
      <span data-testid="bar-labels">{data.labels.join(' | ')}</span>
      {data.datasets.map((set) => (
        <span key={set.label} data-testid={`bar-series-${set.label}`}>
          {set.data.join(',')}
        </span>
      ))}
    </div>
  ),
  Doughnut: ({ data, options, 'aria-label': name }: { data: ChartData; options: DoughnutOptions; 'aria-label': string }) => (
    <div data-testid={`doughnut-${name}`}>
      <span data-testid="doughnut-labels">{data.labels.join(' | ')}</span>
      <span data-testid="doughnut-values">{data.datasets[0].data.join(',')}</span>
      <span data-testid="doughnut-tooltip">
        {options.plugins.tooltip.callbacks?.label({ label: data.labels[0], raw: data.datasets[0].data[0] })}
      </span>
    </div>
  ),
}));

const tileByLabel = (label: string) =>
  screen.getAllByTestId('stat-card').find((card) => within(card).queryByText(label)) as HTMLElement;
const value = (label: string) => within(tileByLabel(label)).getByTestId('stat-value').textContent;
const hint = (label: string) => within(tileByLabel(label)).getByTestId('stat-hint').textContent;

describe('ReferralDashboardPage', () => {
  it('shows every headline number, both monthly charts, both splits and the top referrers', async () => {
    renderWithProviders(<ReferralDashboardPage />, {
      mocks: [referralStatsMock(12), dashboardLayoutMock('loyalty.referrals')],
    });
    expect(await screen.findByRole('heading', { name: 'Refer & Earn' })).toBeInTheDocument();
    await waitFor(() => expect(value('Codes handed out')).toBe('1,250'));
    expect(screen.getByText(/Each side of a referral earns 50 coins today\./)).toBeInTheDocument();
    expect(hint('Codes handed out')).toBe('40 have brought a signup');
    expect(value('Codes not used yet')).toBe('1,210');
    expect(value('Joined with a code')).toBe('64');
    expect(value('Paid since joining')).toBe('30');
    expect(value('Yet to pay')).toBe('34');
    expect(value('Conversion')).toBe('46.9%');
    expect(value('Referral coins paid')).toBe('6,200');
    expect(hint('Referral coins paid')).toBe('3,200 to referrers · 3,000 to new members');
    // 3 partial + 1 unpaid payouts did not land on both sides.
    expect(value('Payouts incomplete')).toBe('4');

    const monthly = screen.getByTestId('bar-Signups and conversions by month');
    expect(within(monthly).getByTestId('bar-labels')).toHaveTextContent('Jul 26 | Aug 26');
    expect(within(monthly).getByTestId('bar-series-Joined')).toHaveTextContent('20,44');
    expect(within(monthly).getByTestId('bar-series-Paid since')).toHaveTextContent('9,21');
    const coins = screen.getByTestId('bar-Referral coins by month');
    expect(within(coins).getByTestId('bar-series-Coins')).toHaveTextContent('2000,4200');

    const conversion = screen.getByTestId('doughnut-Have referred members paid?');
    expect(within(conversion).getByTestId('doughnut-labels')).toHaveTextContent('Paid since joining | Yet to pay');
    expect(within(conversion).getByTestId('doughnut-values')).toHaveTextContent('30,34');
    expect(within(conversion).getByTestId('doughnut-tooltip')).toHaveTextContent('Paid since joining: 30');
    const payouts = screen.getByTestId('doughnut-Did every payout land?');
    expect(within(payouts).getByTestId('doughnut-labels')).toHaveTextContent('Both sides paid | One side paid | Not paid');
    expect(within(payouts).getByTestId('doughnut-values')).toHaveTextContent('60,3,1');

    expect(screen.getByText('1. Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('8 joined · 5 paid · 400 coins earned')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Asha Rao brought in 8' })).toHaveAttribute('aria-valuenow', '100');
  });

  it('re-reads the stats for the period picked', async () => {
    renderWithProviders(<ReferralDashboardPage />, {
      mocks: [
        referralStatsMock(12),
        referralStatsMock(6, makeReferralStats({ total_referrals: 7 })),
        dashboardLayoutMock('loyalty.referrals'),
      ],
    });
    await waitFor(() => expect(value('Joined with a code')).toBe('64'));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Last 6 months' }));
    await waitFor(() => expect(value('Joined with a code')).toBe('7'));
  });

  it('shows the error banner, dashes on every tile and empty charts when the stats cannot be read', async () => {
    renderWithProviders(<ReferralDashboardPage />, {
      mocks: [referralStatsErrorMock(), dashboardLayoutMock('loyalty.referrals')],
    });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    expect(value('Codes handed out')).toBe('—');
    expect(hint('Codes handed out')).toBe('— have brought a signup');
    expect(value('Conversion')).toBe('—');
    expect(value('Payouts incomplete')).toBe('—');
    expect(screen.getByText(/Each side of a referral earns 0 coins today\./)).toBeInTheDocument();
    expect(screen.getAllByText('No referral activity in this period yet.')).toHaveLength(4);
    expect(screen.getByText('Nobody has signed up with a referral code yet.')).toBeInTheDocument();
  });
});
