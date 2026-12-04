/**
 * Loyalty > Smart Incentive > Dashboard — hosts who offer a discount to members
 * who linger on their pod page, the offers shown, the bookings they won and the
 * discount the hosts gave away.
 *
 * jsdom has no canvas, so Bar and Doughnut are probes that show what the page
 * hands chart.js: labels, series, slice colours and the tooltip a slice reads.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { SmartIncentiveDashboardPage } from '../../src/pages/smart-incentive';
import { SmartIncentiveSplitChart } from '../../src/pages/smart-incentive/SmartIncentiveCharts';
import SmartIncentiveTopHosts from '../../src/pages/smart-incentive/SmartIncentiveTopHosts';
import { renderWithProviders } from '../testkit';
import { dashboardLayoutMock } from '../mocks/dashboard-layout.mock';
import {
  incentiveCurrencyMock,
  incentiveStatsErrorMock,
  incentiveStatsMock,
  makeDiscountShare,
  makeIncentiveStats,
  makeTopHost,
} from '../mocks/smart-incentive.mock';

interface ChartData {
  labels: string[];
  datasets: { label?: string; data: number[]; backgroundColor?: string | string[] }[];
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
  Doughnut: ({ data, options }: { data: ChartData; options: DoughnutOptions }) => (
    <div data-testid="doughnut">
      <span data-testid="doughnut-labels">{data.labels.join(' | ')}</span>
      <span data-testid="doughnut-values">{data.datasets[0].data.join(',')}</span>
      <span data-testid="doughnut-colors">{(data.datasets[0].backgroundColor as string[]).join(' ; ')}</span>
      <span data-testid="doughnut-tooltip">
        {options.plugins.tooltip.callbacks?.label({ label: data.labels[0], raw: data.datasets[0].data[0] })}
      </span>
    </div>
  ),
}));

const tile = (label: string) =>
  screen.getAllByTestId('stat-card').find((card) => within(card).queryByText(label)) as HTMLElement;
const value = (label: string) => within(tile(label)).getByTestId('stat-value').textContent;
const hint = (label: string) => within(tile(label)).getByTestId('stat-hint').textContent;

const defaults = () => [incentiveCurrencyMock(), dashboardLayoutMock('loyalty.smartIncentive')];

describe('SmartIncentiveDashboardPage', () => {
  it('shows the live rules, every tile, both monthly charts, the discount split and the top hosts', async () => {
    renderWithProviders(<SmartIncentiveDashboardPage />, { mocks: [incentiveStatsMock(12), ...defaults()] });
    expect(await screen.findByRole('heading', { name: 'Smart Incentive' })).toBeInTheDocument();
    expect(await screen.findByText(/The offer shows after 30 seconds, and hosts may offer up to 20% off\./)).toBeInTheDocument();
    expect(screen.queryByText(/The programme is switched off/)).not.toBeInTheDocument();

    expect(value('Hosts opted in')).toBe('14');
    expect(hint('Hosts opted in')).toBe('40 pods · 9 still to happen');
    expect(value('Average discount')).toBe('11.5%');
    expect(hint('Average discount')).toBe('Across opted-in pods · maximum 20%');
    expect(value('Offers shown')).toBe('2,400');
    expect(value('Booked with the offer')).toBe('300');
    expect(hint('Booked with the offer')).toBe('12.5% of the offers shown');
    expect(value('Discount given')).toBe('₹18,500');

    const offers = screen.getByTestId('bar-Offers and bookings by month');
    expect(within(offers).getByTestId('bar-labels')).toHaveTextContent('Jul 26 | Aug 26');
    expect(within(offers).getByTestId('bar-series-Offers shown')).toHaveTextContent('1000,1400');
    expect(within(offers).getByTestId('bar-series-Booked')).toHaveTextContent('120,180');
    expect(within(screen.getByTestId('bar-Discount given by month')).getByTestId('bar-series-Discount')).toHaveTextContent(
      '7000,11500',
    );

    expect(screen.getByTestId('doughnut-labels')).toHaveTextContent('10% off | 20% off');
    expect(screen.getByTestId('doughnut-values')).toHaveTextContent('25,15');
    expect(screen.getByTestId('doughnut-tooltip')).toHaveTextContent('10% off: 25');

    expect(screen.getByText('1. Kabir Host')).toBeInTheDocument();
    expect(screen.getByText('6 pods · 12.5% off on average · 1,200 booked · ₹4,500 given')).toBeInTheDocument();
  });

  it('warns that the programme is off, and re-reads for the period picked', async () => {
    renderWithProviders(<SmartIncentiveDashboardPage />, {
      mocks: [
        incentiveStatsMock(12, makeIncentiveStats({ enabled: false })),
        incentiveStatsMock(24, makeIncentiveStats({ enabled: false, offers_shown: 9000 })),
        ...defaults(),
      ],
    });
    expect(await screen.findByText(/^The programme is switched off: no pod page shows an offer/)).toBeInTheDocument();
    await waitFor(() => expect(value('Offers shown')).toBe('2,400'));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Last 24 months' }));
    await waitFor(() => expect(value('Offers shown')).toBe('9,000'));
  });

  it('shows the error, dashes and no guessed rules when the stats cannot be read', async () => {
    renderWithProviders(<SmartIncentiveDashboardPage />, { mocks: [incentiveStatsErrorMock(), ...defaults()] });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    expect(screen.queryByText(/The offer shows after/)).not.toBeInTheDocument();
    expect(value('Hosts opted in')).toBe('—');
    expect(hint('Hosts opted in')).toBe('— pods · — still to happen');
    expect(value('Average discount')).toBe('—');
    expect(hint('Average discount')).toBe('Across opted-in pods · maximum —%');
    expect(hint('Booked with the offer')).toBe('—% of the offers shown');
    expect(value('Discount given')).toBe('—');
    expect(screen.getAllByText('No offers in this period yet.')).toHaveLength(2);
    expect(screen.getAllByText('No host has switched Smart Incentive on yet.')).toHaveLength(2);
  });
});

describe('SmartIncentiveSplitChart', () => {
  it('tints each slice by its own percentage, stretching the scale to a pod above a lowered cap', () => {
    renderWithProviders(
      <SmartIncentiveSplitChart loading={false} maxPct={10} shares={[makeDiscountShare(10, 4), makeDiscountShare(40, 1)]} />,
    );
    const [low, high] = (screen.getByTestId('doughnut-colors').textContent ?? '').split(' ; ');
    // 40% is the top of the scale (full colour); 10% is a quarter of the way up from the faintest tint.
    expect(high).toMatch(/, 1\)$/);
    expect(low).toMatch(/, 0\.5125\)$/);
  });

  it('spins while the split loads', () => {
    renderWithProviders(<SmartIncentiveSplitChart loading maxPct={0} shares={[]} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

describe('SmartIncentiveTopHosts', () => {
  it('names a host by email, then id, when no name is on file', () => {
    renderWithProviders(
      <SmartIncentiveTopHosts
        symbol="$"
        loading={false}
        hosts={[
          makeTopHost({ user_id: 'u-1', name: '', email: 'zoya@duncit.com', discount_given: 120 }),
          makeTopHost({ user_id: 'u-2', name: '', email: '' }),
        ]}
      />,
    );
    expect(screen.getByText('1. zoya@duncit.com')).toBeInTheDocument();
    expect(screen.getByText('2. u-2')).toBeInTheDocument();
    expect(screen.getByText('6 pods · 12.5% off on average · 1,200 booked · $120 given')).toBeInTheDocument();
    expect(screen.getByRole('list').tagName).toBe('OL');
  });
});
