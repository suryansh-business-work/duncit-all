/** The wallet page's payout cycle card: shown once the wallet loads, and a save refreshes the wallet. */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import { MY_WALLET, SET_MY_PAYOUT_CYCLE } from '../queries';
import WalletPage from '../WalletPage';

vi.mock('../../../components/notify', () => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
// The dialog is tested with @duncit/forms; here only that the row opens and closes it.
vi.mock('../statement', () => ({
  StatementForm: ({ onClose }: Readonly<{ onClose: () => void }>) => (
    <button type="button" data-testid="mock-statement" onClick={onClose} />
  ),
}));

const wallet = (choice: string | null) => ({
  balance: 2500,
  currency_symbol: '₹',
  payout_mode: choice ?? 'WEEKLY',
  payout_mode_choice: choice,
  default_payout_mode: 'WEEKLY',
  next_payout_at: '2026-12-21T12:30:00.000Z',
  min_withdrawal_amount: 0,
  can_withdraw: true,
  on_hold_amount: 0,
  pending_payouts_amount: 0,
  verified_payout_accounts: [],
});
const walletMock = (choice: string | null): MockedResponse => ({
  request: { query: MY_WALLET },
  result: { data: { myWallet: wallet(choice), myWalletTransactions: [], myWithdrawals: [] } },
});

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <WalletPage />
      </MemoryRouter>
    </MockedProvider>
  );

describe('WalletPage payout cycle', () => {
  it("shows the person's cycle, and a save reloads the wallet", async () => {
    const reload = vi.fn(() => ({ data: { myWallet: wallet('MONTH_END'), myWalletTransactions: [], myWithdrawals: [] } }));
    renderPage([
      walletMock(null),
      {
        request: { query: SET_MY_PAYOUT_CYCLE, variables: { mode: 'MONTH_END' } },
        result: { data: { setMyPayoutCycle: { payout_mode: 'MONTH_END', payout_mode_choice: 'MONTH_END', default_payout_mode: 'WEEKLY', next_payout_at: '2026-12-31T12:30:00.000Z' } } },
      },
      { request: { query: MY_WALLET }, result: reload },
    ]);
    const card = await screen.findByTestId('wallet-payout-cycle');
    const defaultLabel = fallbackT('withdraw.cycle.default', { vars: { cycle: fallbackT('withdraw.cycle.weekly') } });
    expect(within(card).getByRole('combobox')).toHaveTextContent(defaultLabel);
    fireEvent.mouseDown(within(card).getByRole('combobox'));
    fireEvent.click(await screen.findByTestId('payout-cycle-MONTH_END'));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(card).getByRole('combobox')).toHaveTextContent(fallbackT('withdraw.cycle.monthEnd')));
  });

  it('offers the statement as its own row and the withdrawal as a full-width button', async () => {
    renderPage([walletMock(null)]);
    const row = await screen.findByTestId('wallet-statement');
    expect(row).toHaveTextContent(fallbackT('withdraw.statement.title'));
    expect(row).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.getByTestId('wallet-withdraw')).toHaveClass('MuiButton-fullWidth');
    expect(screen.queryByTestId('mock-statement')).not.toBeInTheDocument();
    fireEvent.click(row);
    fireEvent.click(screen.getByTestId('mock-statement'));
    expect(screen.queryByTestId('mock-statement')).not.toBeInTheDocument();
  });

  it('shows no cycle card when the wallet could not be loaded', async () => {
    renderPage([{ request: { query: MY_WALLET }, error: new Error('Network down') }]);
    expect(await screen.findByTestId('wallet-page-error')).toHaveTextContent('Network down');
    expect(screen.queryByTestId('wallet-payout-cycle')).not.toBeInTheDocument();
  });
});
