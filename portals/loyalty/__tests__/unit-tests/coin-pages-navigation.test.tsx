/**
 * Duncit Coin pages — a ledger row opens its own page, and a grant still lands
 * (and the saved rules stay on screen) when the refresh after it fails.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route } from 'react-router';
import { CoinSettingsPage, CoinTransactionsPage } from '../../src/pages/duncit-coin';
import { COIN_SETTINGS } from '../../src/pages/duncit-coin/queries';
import { notifySuccess } from './mocks/dialogs';
import { resetTableControls, tableControls } from './mocks/table';
import { renderWithProviders } from '../testkit';
import {
  adjustUserCoinsMock,
  coinCurrencyMock,
  coinPodPickerMock,
  coinSettingsMock,
  coinUserSearchMock,
  makeCoinTxn,
} from '../mocks/coin.mock';

beforeEach(() => {
  resetTableControls();
  notifySuccess.mockClear();
});

describe('CoinTransactionsPage', () => {
  it('opens a ledger row’s own page', async () => {
    tableControls.rowsByKey = { coinTransactionsTable: [makeCoinTxn({ id: 'txn-42' })] };
    renderWithProviders(<CoinTransactionsPage />, {
      path: '/duncit-coin/transactions',
      entry: '/duncit-coin/transactions',
      mocks: [coinCurrencyMock(), coinPodPickerMock()],
      extra: <Route path="/duncit-coin/transactions/:id" element={<div data-testid="txn-page">txn page</div>} />,
    });
    fireEvent.click(await screen.findByTestId('row-open'));
    expect(await screen.findByTestId('txn-page')).toBeInTheDocument();
  });
});

describe('CoinSettingsPage', () => {
  it('keeps the saved rules on screen when the refresh after a grant fails', async () => {
    renderWithProviders(<CoinSettingsPage />, {
      mocks: [
        { ...coinSettingsMock(), maxUsageCount: 1 },
        { request: { query: COIN_SETTINGS }, error: new Error('settings refresh failed') },
        coinCurrencyMock(),
        coinUserSearchMock('as'),
        coinUserSearchMock('Asha Rao — asha@duncit.com'),
        adjustUserCoinsMock(),
      ],
    });
    const shopRate = () => screen.getByLabelText(/^Shop earn rate/) as HTMLInputElement;
    await waitFor(() => expect(shopRate().value).toBe('3'));

    const userBox = screen.getByRole('combobox', { name: /^User/ });
    fireEvent.focus(userBox);
    fireEvent.change(userBox, { target: { value: 'as' } });
    fireEvent.click(await screen.findByRole('option', { name: /Asha Rao/ }, { timeout: 2000 }));
    fireEvent.change(screen.getByLabelText(/^Coins(?! per)/), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'Goodwill for the rained-out pod' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply adjustment' }));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Asha Rao now holds 170 coins'));
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^User/ })).toHaveValue(''));
    expect(shopRate().value).toBe('3');
  });
});
