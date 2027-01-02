/** The wallet page's money rows: what is held and why, each entry's recorded lines, and its downloads. */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { logs } from '@duncit/logs';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import { COMMISSION_INVOICE_FILE, MY_WALLET, PAYOUT_STATEMENT_FILE } from '../queries';
import WalletPage from '../WalletPage';

const download = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (original) => ({ ...(await original<object>()), downloadBase64File: download }));

afterEach(() => {
  cleanup();
  download.mockReset();
});

const wallet = {
  balance: 900,
  currency_symbol: '₹',
  payout_mode: 'WEEKLY',
  payout_mode_choice: null,
  default_payout_mode: 'WEEKLY',
  next_payout_at: '2026-12-21T12:30:00.000Z',
  min_withdrawal_amount: 0,
  can_withdraw: true,
  on_hold_amount: 400,
  pending_payouts_amount: 250,
  verified_payout_accounts: [{ id: 'USER:1', payout_method: 'UPI', destination_masked: 'as***@upi' }],
};

const earning = {
  id: 't1',
  type: 'CREDIT',
  amount: 900,
  balance_after: 900,
  source: 'POD_COMPLETION',
  reason: 'Payout for Sunset Pod',
  created_at: '2026-03-20T09:00:00.000Z',
  reference: 'rel_1',
  status: 'CREDITED',
  pod_title: 'Sunset Pod',
  payout_kind: 'HOST_PAYMENT',
  gross_amount: 1000,
  deductions: [{ type: 'COMMISSION', pct: 10, amount: 100 }],
  has_payout_statement: true,
  commission_invoice_release_id: null,
};
const debit = {
  ...earning,
  id: 't2',
  type: 'DEBIT',
  source: 'WITHDRAWAL',
  amount: 400,
  reason: 'Withdrawal requested',
  reference: 'wd_1',
  status: 'PENDING',
  pod_title: '',
  payout_kind: null,
  gross_amount: null,
  deductions: [],
  has_payout_statement: false,
};
const withdrawal = {
  id: 'w1',
  withdrawal_id: 'wd_1',
  amount: 400,
  status: 'PENDING',
  payout_method: 'UPI',
  scheduled_for: '2026-03-27T09:00:00.000Z',
  reject_reason: '',
  created_at: '2026-03-21T09:00:00.000Z',
  razorpay_payout_id: 'pout_1',
  payout_utr: '',
  display_status: 'PROCESSING',
  requested_amount: 400,
  approved_amount: null,
  decision_reason: '',
  payout_failure_reason: '',
  destination_masked: 'as***@upi',
  paid_at: null,
};

const walletWith = (transactions: object[]): MockedResponse => ({
  request: { query: MY_WALLET },
  result: { data: { myWallet: wallet, myWalletTransactions: transactions, myWithdrawals: [withdrawal] } },
});
const walletMock = walletWith([earning, debit]);
const sale = { ...earning, payout_kind: 'ECOMM_PAYMENT', has_payout_statement: false, commission_invoice_release_id: 'r9' };
const invoiceRequest = { query: COMMISSION_INVOICE_FILE, variables: { release_doc_id: 'r9' } };
const statementRequest = { query: PAYOUT_STATEMENT_FILE, variables: { transaction_id: 't1' } };

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <WalletPage />
      </MemoryRouter>
    </MockedProvider>
  );

describe('WalletPage ledger', () => {
  it('shows what is held, each recorded line, the reference ids and where a withdrawal goes', async () => {
    renderPage([walletMock]);
    expect((await screen.findByTestId('wallet-hold-onHold')).textContent).toContain('₹400.00');
    expect(screen.getByTestId('wallet-hold-account').textContent).toContain('UPI as***@upi');
    expect(screen.getByTestId('wallet-transaction-t1-lines').textContent).toContain(fallbackT('withdraw.ledger.line.gross'));
    expect(screen.getByTestId('wallet-transaction-t2-reference').textContent).toContain('wd_1');
    expect(screen.queryByTestId('wallet-transaction-t2-statement')).toBeNull();
    const row = screen.getByTestId('wallet-withdrawal-w1');
    expect(row.textContent).toContain(fallbackT('withdraw.ledger.status.PROCESSING'));
    expect(row.textContent).toContain('UPI as***@upi');
    expect(screen.getByTestId('wallet-withdrawal-w1-payment-id').textContent).toContain('pout_1');
  });

  it('downloads the payout statement behind an earning', async () => {
    renderPage([
      walletMock,
      {
        request: statementRequest,
        result: { data: { myPayoutStatementFile: { filename: 'payout-rel_1.pdf', mime: 'application/pdf', content_base64: 'JVBE' } } },
      },
    ]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-statement'));
    await waitFor(() => expect(download).toHaveBeenCalledWith('JVBE', 'payout-rel_1.pdf', 'application/pdf'));
  });

  it('says so when the statement cannot be prepared', async () => {
    renderPage([walletMock, { request: statementRequest, result: { errors: [new GraphQLError('No statement')] } }]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-statement'));
    expect(await screen.findByTestId('wallet-transaction-t1-statement-error')).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it('offers the commission invoice only on an earning that has one', async () => {
    renderPage([walletMock]);
    await screen.findByTestId('wallet-transaction-t1-statement');
    expect(screen.queryByTestId('wallet-transaction-t1-commission-invoice')).toBeNull();
  });

  it('downloads the commission invoice behind a product-sale earning', async () => {
    const file = { filename: 'commission-invoice-DUN-2627-000001.pdf', mime: 'application/pdf', content_base64: 'JVBE' };
    renderPage([walletWith([sale]), { request: invoiceRequest, result: { data: { commissionInvoiceFile: file } } }]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-commission-invoice'));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith('JVBE', 'commission-invoice-DUN-2627-000001.pdf', 'application/pdf')
    );
    expect(screen.queryByTestId('wallet-transaction-t1-commission-invoice-error')).toBeNull();
  });

  it('says so, and logs it, when the commission invoice cannot be prepared', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn');
    renderPage([walletWith([sale]), { request: invoiceRequest, result: { errors: [new GraphQLError('No invoice')] } }]);
    fireEvent.click(await screen.findByTestId('wallet-transaction-t1-commission-invoice'));
    expect((await screen.findByTestId('wallet-transaction-t1-commission-invoice-error')).textContent).toContain(
      fallbackT('withdraw.ledger.commissionInvoiceFailed')
    );
    expect(warn).toHaveBeenCalledWith('WalletPage', 'downloadCommissionInvoice', { error: expect.anything() });
    expect(download).not.toHaveBeenCalled();
  });
});
