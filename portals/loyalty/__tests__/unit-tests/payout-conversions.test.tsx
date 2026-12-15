/**
 * Loyalty > Duncit Coin > Payout Conversions — the completed pods whose payout
 * counted members' coins as money, what Duncit funded on each, and the totals
 * paid and still waiting on Finance.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { PayoutConversionsPage } from '../../src/pages/duncit-coin';
import { renderWithProviders } from '../testkit';
import { resetTableControls, tableControls } from './mocks/table';
import {
  conversionStatsErrorMock,
  conversionStatsMock,
  makeConversionRow,
  makeConversionStats,
} from '../mocks/payout-conversion.mock';

const cells = (field: string) => screen.getAllByTestId(`cell-${field}`).map((cell) => cell.textContent);

beforeEach(() => resetTableControls());

describe('PayoutConversionsPage', () => {
  it('lists each pod with the coins Duncit converted, the money and the payout status', async () => {
    tableControls.rowsByKey = {
      coinPayoutConversionsTable: [
        makeConversionRow(),
        makeConversionRow({ id: 'rel-2', status: 'PENDING', pod_title: '', host_name: '', coins_converted: 120.5, reviewed_at: null }),
        makeConversionRow({ id: 'rel-3', status: 'REJECTED', host_payout: 0 }),
      ],
    };
    renderWithProviders(<PayoutConversionsPage />, { mocks: [conversionStatsMock()], path: '/', entry: '/' });

    expect(await screen.findByRole('heading', { name: 'Payout Conversions' })).toBeInTheDocument();
    await waitFor(() => expect(cells('coins_converted')).toEqual(['₹1,000.00', '₹120.50', '₹1,000.00']));
    expect(cells('pod_title')).toEqual(['Sunday Pottery', '—', 'Sunday Pottery']);
    expect(cells('host_name')).toEqual(['Asha Host', '—', 'Asha Host']);
    expect(cells('attended_total')).toEqual(['₹3,000.00', '₹3,000.00', '₹3,000.00']);
    expect(cells('host_payout')).toEqual(['₹1,850.50', '₹1,850.50', '₹0.00']);
    expect(cells('status')).toEqual(['Paid', 'Waiting on Finance', 'Rejected']);
    expect(cells('reviewed_at')[1]).toBe('—');
    expect(screen.getByText(/counts as ₹1, so the host and the venue are paid/)).toBeInTheDocument();
  });

  it('shows what was converted on paid payouts and what still waits on Finance', async () => {
    renderWithProviders(<PayoutConversionsPage />, { mocks: [conversionStatsMock()], path: '/', entry: '/' });

    const totals = await screen.findByTestId('payout-conversion-totals');
    expect(within(totals).getByText('Converted on paid payouts: ₹2,500.00 · 4 pods')).toBeInTheDocument();
    expect(within(totals).getByText('Waiting on Finance: ₹750.00 · 2 pods')).toBeInTheDocument();
    expect(screen.getByTestId('table-empty')).toHaveTextContent('No completed pod has converted coins into its payout yet.');
  });

  it('uses the console currency the server sends', async () => {
    renderWithProviders(<PayoutConversionsPage />, {
      mocks: [conversionStatsMock(makeConversionStats({ currency_symbol: '$', converted_paid: 10, pods_paid: 1 }))],
      path: '/',
      entry: '/',
    });
    expect(await screen.findByText('Converted on paid payouts: $10.00 · 1 pods')).toBeInTheDocument();
  });

  it('says the totals could not be loaded instead of showing zeros', async () => {
    renderWithProviders(<PayoutConversionsPage />, { mocks: [conversionStatsErrorMock()], path: '/', entry: '/' });

    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    expect(screen.queryByTestId('payout-conversion-totals')).not.toBeInTheDocument();
  });
});
