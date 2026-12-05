import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import CoinHistoryList from '../CoinHistoryList';
import CoinTransactionPage from '../CoinTransactionPage';
import { MY_COIN_TRANSACTIONS, type CoinTransaction } from '../queries';

const h = vi.hoisted(() => ({ useQuery: vi.fn(), refetch: vi.fn() }));

vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useQuery: h.useQuery }));
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDate: (d: string) => `day:${d}`, formatDateTime: (d: string) => `at:${d}` }),
}));

const txn = (over: Partial<CoinTransaction> = {}): CoinTransaction => ({
  id: 't1',
  type: 'CREDIT',
  amount: 25,
  balance_after: 125,
  source: 'PAYMENT_EARN',
  reason: 'Joined Sunset Jam',
  payment_id: 'pay_42',
  spend_amount: 500,
  earn_pct: 5,
  expires_at: '2027-06-01T00:00:00.000Z',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

const Where = () => {
  const location = useLocation();
  return <div data-testid="where">{location.pathname + location.search}</div>;
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/duncit-coin/:txnId" element={<CoinTransactionPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

/** The ledger query answers `ledger`; the finance query answers the currency. */
const answer = (ledger: object) => {
  h.useQuery.mockImplementation((doc: unknown) =>
    doc === MY_COIN_TRANSACTIONS
      ? { refetch: h.refetch, ...ledger }
      : { data: { publicFinanceSettings: { currency_symbol: '₹' } } },
  );
};

beforeEach(() => {
  h.useQuery.mockReset();
  h.refetch.mockReset().mockResolvedValue({});
});

describe('CoinHistoryList', () => {
  it('makes every row a link to that transaction, signed by direction', () => {
    render(
      <MemoryRouter>
        <CoinHistoryList transactions={[txn(), txn({ id: 't2', type: 'DEBIT', source: 'PAYMENT_REDEEM', amount: 10 })]} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('coin-row-t1')).toHaveAttribute('href', '/duncit-coin/t1');
    expect(screen.getByTestId('coin-row-t2')).toHaveAttribute('href', '/duncit-coin/t2');
    expect(screen.getByTestId('coin-row-t1')).toHaveTextContent('+25');
    expect(screen.getByTestId('coin-row-t2')).toHaveTextContent('−10');
  });

  it('says so when there is no coin activity', () => {
    render(
      <MemoryRouter>
        <CoinHistoryList transactions={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('coin-history-empty')).toBeInTheDocument();
  });
});

describe('CoinTransactionPage', () => {
  it('opens from a row tap onto that row', () => {
    answer({ data: { myCoinBalance: {}, myCoinTransactions: [txn({ id: 'other' }), txn()] }, loading: false });
    render(
      <MemoryRouter initialEntries={['/duncit-coin']}>
        <Routes>
          <Route path="/duncit-coin" element={<CoinHistoryList transactions={[txn()]} />} />
          <Route path="/duncit-coin/:txnId" element={<CoinTransactionPage />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId('coin-row-t1'));
    expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('+25');
  });

  it('shows the signed amount and every fact the row has', () => {
    answer({ data: { myCoinBalance: {}, myCoinTransactions: [txn()] }, loading: false });
    renderAt('/duncit-coin/t1');
    expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('+25');
    expect(screen.getByTestId('coin-txn-fact-type')).toHaveTextContent('Earned');
    expect(screen.getByTestId('coin-txn-fact-date')).toHaveTextContent('at:2026-12-01T10:00:00.000Z');
    expect(screen.getByTestId('coin-txn-fact-balance')).toHaveTextContent('125');
    expect(screen.getByTestId('coin-txn-fact-validTill')).toHaveTextContent('day:2027-06-01T00:00:00.000Z');
    expect(screen.getByTestId('coin-txn-fact-earnedOn')).toHaveTextContent('₹500 payment at 5%');
    expect(screen.getByTestId('coin-txn-fact-payment')).toHaveTextContent('pay_42');
    expect(screen.getByTestId('coin-txn-fact-reference')).toHaveTextContent('t1');
  });

  it('still states the earn base before Finance has answered with its currency', () => {
    h.useQuery.mockImplementation((doc: unknown) =>
      doc === MY_COIN_TRANSACTIONS
        ? { data: { myCoinBalance: {}, myCoinTransactions: [txn()] }, loading: false, refetch: h.refetch }
        : { data: undefined },
    );
    renderAt('/duncit-coin/t1');
    expect(screen.getByTestId('coin-txn-fact-earnedOn')).toHaveTextContent(/^Earned on500 payment at 5%$/);
  });

  it('draws a debit with a minus and none of the facts it does not have', () => {
    const debit = txn({ type: 'DEBIT', source: 'COIN_EXPIRY', amount: 8, expires_at: null, spend_amount: 0, payment_id: null, reason: '' });
    answer({ data: { myCoinBalance: {}, myCoinTransactions: [debit] }, loading: false });
    renderAt('/duncit-coin/t1');
    expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('−8');
    expect(screen.getByTestId('coin-txn-fact-type')).toHaveTextContent('Expired');
    expect(screen.queryByTestId('coin-txn-fact-validTill')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-txn-fact-payment')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-txn-fact-reason')).not.toBeInTheDocument();
  });

  it('opens a Payment support ticket already filled in with this transaction', () => {
    answer({ data: { myCoinBalance: {}, myCoinTransactions: [txn()] }, loading: false });
    renderAt('/duncit-coin/t1');
    fireEvent.click(screen.getByTestId('coin-txn-get-help'));
    const url = new URL(screen.getByTestId('where').textContent ?? '', 'https://m.example');
    expect(url.pathname).toBe('/support/tickets');
    expect(url.searchParams.get('category')).toBe('PAYMENT');
    expect(url.searchParams.get('subject')).toBe('Duncit Coin: Earned +25');
    const message = url.searchParams.get('message') ?? '';
    expect(message).toContain('I need help with this Duncit Coin transaction:');
    expect(message).toContain('Transaction ID: t1');
    expect(message).toContain('Payment reference: pay_42');
  });

  it('shows a spinner while the ledger first loads', () => {
    answer({ data: undefined, loading: true });
    renderAt('/duncit-coin/t1');
    expect(screen.getByTestId('coin-txn-loading')).toBeInTheDocument();
  });

  it('says the load failed and tries again on request', () => {
    answer({ data: undefined, loading: false, error: new Error('down') });
    renderAt('/duncit-coin/t1');
    expect(screen.getByTestId('coin-txn-error')).toHaveTextContent('Could not load your Duncit Coins');
    fireEvent.click(screen.getByTestId('coin-txn-retry'));
    expect(h.refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the page up when the retry fails too', async () => {
    h.refetch.mockReset().mockRejectedValue(new Error('still down'));
    answer({ data: undefined, loading: false, error: new Error('down') });
    renderAt('/duncit-coin/t1');
    fireEvent.click(screen.getByTestId('coin-txn-retry'));
    await Promise.resolve();
    expect(screen.getByTestId('coin-txn-error')).toBeInTheDocument();
  });

  it('says it cannot find a transaction outside the ledger and leads back to the coin page', () => {
    answer({ data: { myCoinBalance: {}, myCoinTransactions: [txn()] }, loading: false });
    renderAt('/duncit-coin/someone-elses');
    expect(screen.getByTestId('coin-txn-not-found')).toHaveTextContent('We could not find this transaction');
    fireEvent.click(screen.getByText('Back to Duncit Coin'));
    expect(screen.getByTestId('where')).toHaveTextContent('/duncit-coin');
  });

  it('goes back to the coin page from the header', () => {
    answer({ data: { myCoinBalance: {}, myCoinTransactions: [txn()] }, loading: false });
    renderAt('/duncit-coin/t1');
    fireEvent.click(screen.getByTestId('coin-txn-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/duncit-coin');
  });
});
