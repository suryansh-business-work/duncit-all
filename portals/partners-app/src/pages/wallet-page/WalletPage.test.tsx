import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter } from 'react-router';
import WalletPage from './WalletPage';
import {
  COMMISSION_INVOICE_FILE,
  MY_PAYOUT_ACCOUNTS,
  MY_WALLET,
  PAYOUT_STATEMENT_FILE,
  REQUEST_WITHDRAWAL,
  SET_MY_PAYOUT_CYCLE,
} from './queries';

// Apollo + MUI transitions are slow on a loaded CI box.
configure({ asyncUtilTimeout: 5000 });
afterEach(cleanup);

interface WalletPayload {
  balance: number;
  currency_symbol: string;
  payout_mode: string;
  payout_mode_choice: string | null;
  default_payout_mode: string;
  next_payout_at: string | null;
}

const wallet: WalletPayload = {
  balance: 1250.5,
  currency_symbol: '₹',
  payout_mode: 'WEEKLY',
  payout_mode_choice: null,
  default_payout_mode: 'WEEKLY',
  next_payout_at: '2026-04-01T00:00:00',
};

const transaction = (over: Record<string, unknown> = {}) => ({
  __typename: 'WalletTransaction',
  id: 't1',
  type: 'CREDIT',
  amount: 900,
  balance_after: 1250.5,
  source: 'POD_PAYOUT',
  reason: 'Pod DUN-1042 payout',
  created_at: '2026-03-20T09:00:00',
  reference: 'rel_1',
  status: 'CREDITED',
  pod_title: '',
  payout_kind: null,
  gross_amount: null,
  deductions: [],
  has_payout_statement: false,
  commission_invoice_release_id: null,
  ...over,
});

const withdrawal = (over: Record<string, unknown> = {}) => ({
  __typename: 'WalletWithdrawal',
  id: 'w1',
  withdrawal_id: 'DUN-WD-1',
  amount: 400,
  status: 'PENDING',
  payout_method: 'UPI',
  scheduled_for: null,
  reject_reason: '',
  created_at: '2026-03-21T09:00:00',
  // Empty until Razorpay and the bank have them.
  razorpay_payout_id: '',
  payout_utr: '',
  display_status: 'PENDING',
  requested_amount: 400,
  approved_amount: null,
  decision_reason: '',
  payout_failure_reason: '',
  destination_masked: 'as***@upi',
  paid_at: null,
  ...over,
});

const walletMock = (
  over: Partial<WalletPayload> = {},
  transactions: ReturnType<typeof transaction>[] = [],
  withdrawals: ReturnType<typeof withdrawal>[] = [],
): MockedResponse => ({
  request: { query: MY_WALLET },
  result: {
    data: {
      myWallet: {
        __typename: 'Wallet',
        ...wallet,
        min_withdrawal_amount: 0,
        can_withdraw: (over.balance ?? wallet.balance) > 0,
        on_hold_amount: 0,
        pending_payouts_amount: 0,
        verified_payout_accounts: [],
        ...over,
      },
      myWalletTransactions: transactions,
      myWithdrawals: withdrawals,
    },
  },
});

const accountsMock: MockedResponse = {
  request: { query: MY_PAYOUT_ACCOUNTS },
  result: {
    data: {
      myPayoutAccounts: [
        { __typename: 'MyPayoutAccount', id: 'USER:1', label: '', payout_method: 'UPI', account_holder_name: 'Asha Rao', destination_masked: 'as***@upi' },
      ],
    },
  },
};

const renderWallet = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter>
        <WalletPage />
      </MemoryRouter>
    </MockedProvider>,
  );

describe('WalletPage', () => {
  it('shows a spinner and no wallet chrome until the first result lands', () => {
    renderWallet([walletMock()]);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('Available balance')).toBeNull();
  });

  it('renders the balance to two decimals with the server currency symbol', async () => {
    renderWallet([walletMock({ currency_symbol: '$', balance: 42 })]);
    expect(await screen.findByText('$42.00')).toBeTruthy();
  });

  it('describes the payout cycle for the wallet payout mode', async () => {
    renderWallet([walletMock({ payout_mode: 'IMMEDIATE' })]);
    const caption = await screen.findByText(/Paid immediately after approval/);
    expect(caption.textContent).toContain('Next cycle');
    expect(caption.textContent).toContain('2026');
  });

  it('leaves the cycle description blank for an unknown payout mode and dashes an unparsable date', async () => {
    renderWallet([walletMock({ payout_mode: 'QUARTERLY', next_payout_at: 'not-a-date' })]);
    const caption = await screen.findByText(/Next cycle/);
    expect(caption.textContent).toBe(' · Next cycle —');
  });

  it('disables Withdraw on a zero balance', async () => {
    renderWallet([walletMock({ balance: 0 })]);
    expect((await screen.findByTestId('wallet-balance')).textContent).toContain('₹0.00');
    expect(screen.getByRole('button', { name: 'Withdraw' }).hasAttribute('disabled')).toBe(true);
  });

  it('says what balance is needed when the role-wise minimum is not reached, and keeps Withdraw off', async () => {
    renderWallet([walletMock({ balance: 120, min_withdrawal_amount: 500, can_withdraw: false } as never)]);
    expect(await screen.findByText('You can withdraw once your balance reaches ₹500.00.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Withdraw' }).hasAttribute('disabled')).toBe(true);
  });

  it('says nothing about a minimum when the wallet has none', async () => {
    renderWallet([walletMock({ balance: 0, min_withdrawal_amount: 0, can_withdraw: false } as never)]);
    expect((await screen.findByTestId('wallet-balance')).textContent).toContain('₹0.00');
    expect(screen.queryByText(/You can withdraw once/)).toBeNull();
  });

  it('opens the statement download and closes it again', async () => {
    renderWallet([walletMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Download statement' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens the withdrawal dialog capped at the available balance', async () => {
    renderWallet([walletMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    expect(await screen.findByText('Withdraw from wallet')).toBeTruthy();
    expect(screen.getByLabelText(/Amount \(max ₹1250.50\)/)).toBeTruthy();
  });

  it('closes the withdrawal dialog on Cancel', async () => {
    renderWallet([walletMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Withdraw from wallet')).toBeNull());
  });

  it('shows both empty states when nothing has moved yet', async () => {
    renderWallet([walletMock()]);
    expect(await screen.findByText('No withdrawals yet.')).toBeTruthy();
    expect(screen.getByText('Your payouts will show up here.')).toBeTruthy();
  });

  it('lists a pending withdrawal with its amount, method and status', async () => {
    renderWallet([walletMock({}, [], [withdrawal()])]);
    expect(await screen.findByText('Withdrawal · UPI')).toBeTruthy();
    expect(screen.getByText('₹400.00')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.queryByText('No withdrawals yet.')).toBeNull();
  });

  it('shows the payment id and the bank reference of a paid withdrawal, and nothing for one not sent yet', async () => {
    renderWallet([
      walletMock({}, [], [
        withdrawal({ id: 'w-paid', status: 'PAID', display_status: 'PAID', razorpay_payout_id: 'pout_RzpX91', payout_utr: 'UTR55120' }),
        withdrawal({ id: 'w-new' }),
      ]),
    ]);
    expect(await screen.findByTestId('wallet-withdrawal-payout-w-paid')).toHaveProperty('textContent', 'Payment ID: pout_RzpX91');
    expect(screen.getByTestId('wallet-withdrawal-utr-w-paid')).toHaveProperty('textContent', 'Bank reference (UTR): UTR55120');
    expect(screen.queryByTestId('wallet-withdrawal-payout-w-new')).toBeNull();
    expect(screen.queryByTestId('wallet-withdrawal-utr-w-new')).toBeNull();
  });

  it('shows a withdrawal state this console does not know yet in the neutral colour', async () => {
    renderWallet([walletMock({}, [], [withdrawal({ status: 'ON_HOLD', display_status: 'ON_HOLD' })])]);
    const chip = (await screen.findByText('ON_HOLD')).closest('.MuiChip-root') as HTMLElement;
    expect(chip.className).toContain('MuiChip-colorDefault');
  });

  it('appends the rejection reason to a rejected withdrawal', async () => {
    renderWallet([
      walletMock({}, [], [withdrawal({ status: 'REJECTED', display_status: 'REJECTED', reject_reason: 'IFSC mismatch' })]),
    ]);
    expect(await screen.findByText('Reason: IFSC mismatch')).toBeTruthy();
    expect(screen.getByText('Rejected')).toBeTruthy();
  });

  it('signs a credit with + and a debit with −', async () => {
    renderWallet([
      walletMock({}, [
        transaction(),
        transaction({ id: 't2', type: 'DEBIT', amount: 100, reason: '', source: 'WITHDRAWAL' }),
      ]),
    ]);
    expect(await screen.findByText('+₹900.00')).toBeTruthy();
    expect(screen.getByText('−₹100.00')).toBeTruthy();
  });

  it('falls back to the transaction source when it carries no reason', async () => {
    renderWallet([walletMock({}, [transaction({ reason: '', source: 'REFERRAL_BONUS' })])]);
    expect(await screen.findByText('REFERRAL_BONUS')).toBeTruthy();
  });

  it("shows Duncit's default cycle, saves the partner's own pick and reloads the wallet", async () => {
    renderWallet([
      walletMock(),
      {
        request: { query: SET_MY_PAYOUT_CYCLE, variables: { mode: 'MONTH_END' } },
        result: {
          data: {
            setMyPayoutCycle: { __typename: 'Wallet', payout_mode: 'MONTH_END', payout_mode_choice: 'MONTH_END', default_payout_mode: 'WEEKLY', next_payout_at: '2026-04-30T00:00:00' },
          },
        },
      },
      walletMock({ payout_mode: 'MONTH_END', payout_mode_choice: 'MONTH_END' }),
    ]);
    const select = await screen.findByRole('combobox', { name: 'Paid' });
    expect(select.textContent).toBe("Duncit's default (Weekly)");
    fireEvent.mouseDown(select);
    fireEvent.click(await screen.findByTestId('payout-cycle-MONTH_END'));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Paid' }).textContent).toBe('At month end'));
  });

  it('states what is on hold and why, and warns when no account is verified', async () => {
    renderWallet([walletMock({ on_hold_amount: 400, pending_payouts_amount: 900 } as never)]);
    expect((await screen.findByTestId('wallet-hold-onHold')).textContent).toContain('₹400.00');
    expect(screen.getByTestId('wallet-hold-awaiting').textContent).toContain('₹900.00');
    expect(screen.getByTestId('wallet-hold-account').textContent).toContain('No verified bank account');
  });

  it('breaks a payout into its recorded lines and downloads its statement', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderWallet([
      walletMock({}, [
        transaction({
          payout_kind: 'HOST_PAYMENT',
          pod_title: 'Sunset Pod',
          gross_amount: 1000,
          deductions: [{ __typename: 'WalletDeduction', type: 'COMMISSION', pct: 10, amount: 100 }],
          has_payout_statement: true,
        }),
      ]),
      {
        request: { query: PAYOUT_STATEMENT_FILE, variables: { transaction_id: 't1' } },
        result: {
          data: {
            myPayoutStatementFile: {
              __typename: 'WalletStatementFile',
              filename: 'payout-rel_1.pdf',
              mime: 'application/pdf',
              content_base64: 'JVBERg==',
            },
          },
        },
      },
    ]);
    const lines = await screen.findByTestId('wallet-transaction-t1-lines');
    expect(lines.textContent).toBe('Gross amount₹1000.00Duncit commission (10%)−₹100.00Net credited₹900.00');
    expect(screen.getByTestId('wallet-transaction-t1-reference').textContent).toBe('Reference: rel_1');
    fireEvent.click(screen.getByTestId('wallet-transaction-t1-statement'));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('wallet-transaction-t1-statement-error')).toBeNull();
    click.mockRestore();
  });

  it('says so when the payout statement cannot be prepared', async () => {
    renderWallet([
      walletMock({}, [transaction({ has_payout_statement: true })]),
      {
        request: { query: PAYOUT_STATEMENT_FILE, variables: { transaction_id: 't1' } },
        result: { errors: [new GraphQLError('There is no payout statement for this entry')] },
      },
    ]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-statement'));
    expect(await screen.findByTestId('wallet-transaction-t1-statement-error')).toBeTruthy();
  });

  const invoiceRequest = { query: COMMISSION_INVOICE_FILE, variables: { release_doc_id: 'r9' } };

  it('downloads the commission invoice of a product sales earning', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderWallet([
      walletMock({}, [transaction({ payout_kind: 'ECOMM_PAYMENT', commission_invoice_release_id: 'r9' })]),
      {
        request: invoiceRequest,
        result: {
          data: {
            commissionInvoiceFile: {
              __typename: 'CommissionInvoiceFile',
              filename: 'commission-invoice-DUN-2627-000001.pdf',
              mime: 'application/pdf',
              content_base64: 'JVBERg==',
            },
          },
        },
      },
    ]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-commission-invoice'));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('wallet-transaction-t1-commission-invoice-error')).toBeNull();
    click.mockRestore();
  });

  it('says so when the commission invoice cannot be prepared', async () => {
    renderWallet([
      walletMock({}, [transaction({ commission_invoice_release_id: 'r9' })]),
      { request: invoiceRequest, result: { errors: [new GraphQLError('There is no commission invoice for this payout')] } },
    ]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-commission-invoice'));
    expect(await screen.findByTestId('wallet-transaction-t1-commission-invoice-error')).toBeTruthy();
  });

  it('surfaces a query failure as an error alert', async () => {
    renderWallet([
      {
        request: { query: MY_WALLET },
        result: { errors: [new GraphQLError('Wallet is temporarily unavailable')] },
      },
    ]);
    expect(await screen.findByText('Wallet is temporarily unavailable')).toBeTruthy();
  });

  it('closes the dialog and refetches the wallet once a withdrawal to a verified account is requested', async () => {
    renderWallet([
      walletMock(),
      accountsMock,
      {
        request: {
          query: REQUEST_WITHDRAWAL,
          variables: {
            input: {
              amount: 400,
              payout_method: 'UPI',
              account_id: 'USER:1',
            },
          },
        },
        result: {
          data: {
            requestWithdrawal: {
              __typename: 'WalletWithdrawal',
              id: 'w9',
              status: 'PENDING',
            },
          },
        },
      },
      // The refetch that WalletPage fires from onDone — the new balance proves it ran.
      walletMock({ balance: 850.5 }, [], [withdrawal({ id: 'w9', amount: 400 })]),
    ]);

    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    fireEvent.change(await screen.findByLabelText(/Amount/), { target: { value: '400' } });
    expect(await screen.findByText('Asha Rao · as***@upi')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));

    await waitFor(() => expect(screen.queryByText('Withdraw from wallet')).toBeNull());
    expect(await screen.findByText('₹850.50')).toBeTruthy();
    expect(screen.getByText('Withdrawal · UPI')).toBeTruthy();
  });

  it('keeps the dialog open when the withdrawal is under-filled', async () => {
    renderWallet([walletMock(), accountsMock]);
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    fireEvent.change(await screen.findByLabelText(/Amount/), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));

    expect(await screen.findByText('Max 1250.5')).toBeTruthy();
    expect(screen.getByText('Withdraw from wallet')).toBeTruthy();
  });

  it('falls back to ₹0.00 when the account has no wallet document yet', async () => {
    renderWallet([
      {
        request: { query: MY_WALLET },
        result: {
          data: { myWallet: null, myWalletTransactions: null, myWithdrawals: null },
        },
      },
    ]);
    expect((await screen.findByTestId('wallet-balance')).textContent).toContain('₹0.00');
    expect(screen.getByRole('button', { name: 'Withdraw' }).hasAttribute('disabled')).toBe(true);
  });
});
