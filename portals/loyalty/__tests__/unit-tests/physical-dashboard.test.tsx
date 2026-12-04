/**
 * Loyalty > Physical Gift Cards > Dashboard — where every printed coin is now,
 * and coins printed against coins redeemed month by month.
 *
 * jsdom has no canvas, so the Bar is a probe showing what the page hands chart.js.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { PhysicalDashboardPage } from '../../src/pages/gift-cards/physical';
import PhysicalStatTiles from '../../src/pages/gift-cards/physical/PhysicalStatTiles';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import { dashboardLayoutMock } from '../mocks/dashboard-layout.mock';
import { makePhysicalStats, physicalStatsErrorMock, physicalStatsMock } from '../mocks/physical.mock';

vi.mock('react-chartjs-2', () => ({
  Bar: ({ data }: { data: { labels: string[]; datasets: { label: string; data: number[] }[] } }) => (
    <div data-testid="bar-chart">
      <span data-testid="bar-labels">{data.labels.join(' | ')}</span>
      {data.datasets.map((set) => (
        <span key={set.label} data-testid={`bar-series-${set.label}`}>
          {set.data.join(',')}
        </span>
      ))}
    </div>
  ),
}));

beforeEach(() => {
  resetUserContext();
});

const tile = (label: string) =>
  screen.getAllByTestId('stat-card').find((card) => within(card).queryByText(label)) as HTMLElement;

describe('PhysicalDashboardPage', () => {
  it('shows where the printed coins are, the monthly chart and the generate button to a writer', async () => {
    userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
    renderWithProviders(<PhysicalDashboardPage />, {
      mocks: [physicalStatsMock(12), dashboardLayoutMock('loyalty.physical')],
    });
    expect(await screen.findByRole('heading', { name: 'Physical Gift Cards' })).toBeInTheDocument();
    await waitFor(() => expect(within(tile('Coins printed')).getByTestId('stat-value')).toHaveTextContent('6,00,000'));
    expect(within(tile('Coins printed')).getByTestId('stat-hint')).toHaveTextContent('1,200 cards');
    expect(within(tile('Coins redeemed')).getByTestId('stat-value')).toHaveTextContent('1,50,000');
    expect(within(tile('Coins redeemed')).getByTestId('stat-hint')).toHaveTextContent('300 cards');
    expect(within(tile('Coins still owed')).getByTestId('stat-value')).toHaveTextContent('4,40,000');
    expect(within(tile('Expired unredeemed')).getByTestId('stat-hint')).toHaveTextContent('16 cards');
    expect(within(tile('Cancelled')).getByTestId('stat-value')).toHaveTextContent('2,000');
    expect(within(tile('Cards mapped to members')).getByTestId('stat-value')).toHaveTextContent('350');
    expect(within(tile('Cards mapped to members')).queryByTestId('stat-hint')).not.toBeInTheDocument();
    expect(within(tile('Batches')).getByTestId('stat-value')).toHaveTextContent('3');

    expect(screen.getByTestId('bar-labels')).toHaveTextContent('Sep 26 | Oct 26');
    expect(screen.getByTestId('bar-series-Printed')).toHaveTextContent('0,600000');
    expect(screen.getByTestId('bar-series-Redeemed')).toHaveTextContent('0,150000');
    expect(screen.getByRole('link', { name: 'Generate cards' })).toHaveAttribute('href', '/gift-cards/physical/generate');
  });

  it('says the stats could not be read, with blank tiles and no generate button for a reader', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<PhysicalDashboardPage />, {
      mocks: [physicalStatsErrorMock(), dashboardLayoutMock('loyalty.physical')],
    });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    expect(within(tile('Coins printed')).getByTestId('stat-value')).toHaveTextContent('—');
    expect(screen.getByText('No physical card activity in this period yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Generate cards' })).not.toBeInTheDocument();
  });

  it('reads the period from the URL', async () => {
    renderWithProviders(<PhysicalDashboardPage />, {
      initialEntries: ['/?months=6'],
      mocks: [physicalStatsMock(6, makePhysicalStats({ batch_count: 9 })), dashboardLayoutMock('loyalty.physical')],
    });
    await waitFor(() => expect(within(tile('Batches')).getByTestId('stat-value')).toHaveTextContent('9'));
  });
});

describe('PhysicalStatTiles', () => {
  it('spins every tile until the first stats arrive', () => {
    renderWithProviders(<PhysicalStatTiles loading />);
    expect(screen.getAllByTestId('stat-loading')).toHaveLength(7);
  });

  it('keeps the last stats on screen while a refresh loads', () => {
    renderWithProviders(<PhysicalStatTiles loading stats={makePhysicalStats()} />);
    expect(screen.queryByTestId('stat-loading')).not.toBeInTheDocument();
    expect(within(tile('Batches')).getByTestId('stat-value')).toHaveTextContent('3');
  });
});
