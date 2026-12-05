import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CoinHistoryList } from '@/components/duncit-coin';
import { DuncitCoinScreen } from '@/screens/DuncitCoinScreen';
import { DuncitCoinTransactionScreen } from '@/screens/DuncitCoinTransactionScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useCoinLedgerStore, type CoinTransaction } from '@/stores/coin.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({
    formatDate: (d: string) => `day:${d}`,
    formatDateTime: (d: string) => `at:${d}`,
  }),
}));
jest.mock('@/hooks/usePublicFinance', () => ({
  usePublicFinance: () => ({ currency: '₹', gstPct: 0 }),
}));
const mockNavigate = jest.fn();
let mockTxnId = 't1';
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
  useRoute: () => ({ params: { txnId: mockTxnId } }),
}));

const mockRequest = graphqlRequest as jest.Mock;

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

const ledger = (rows: CoinTransaction[]) => ({
  myCoinBalance: {
    balance: 125,
    lifetime_earned: 125,
    earn_pct: 5,
    shop_earn_pct: 2,
    pod_feedback_coins: 0,
    expiring_coins: 0,
    next_expiry_at: null,
  },
  myCoinTransactions: rows,
});

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockTxnId = 't1';
  useCoinLedgerStore.getState().reset();
});

describe('CoinHistoryList', () => {
  it('opens the pressed row, named by what it shows', () => {
    const onOpen = jest.fn();
    renderWithProviders(
      <CoinHistoryList
        transactions={[
          txn(),
          txn({ id: 't2', type: 'DEBIT', source: 'PAYMENT_REDEEM', amount: 10, reason: '' }),
        ]}
        onOpen={onOpen}
      />,
    );
    fireEvent.press(screen.getByLabelText('Redeemed, −10'));
    expect(onOpen).toHaveBeenCalledWith('t2');
    fireEvent.press(screen.getByTestId('coin-row-t1'));
    expect(onOpen).toHaveBeenLastCalledWith('t1');
  });
});

describe('DuncitCoinScreen', () => {
  it('opens a ledger row on the transaction details screen', async () => {
    mockRequest.mockResolvedValue(ledger([txn()]));
    renderWithProviders(<DuncitCoinScreen />);
    await waitFor(() => expect(screen.getByTestId('coin-row-t1')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('coin-row-t1'));
    expect(mockNavigate).toHaveBeenCalledWith('DuncitCoinTransaction', { txnId: 't1' });
  });
});

describe('DuncitCoinTransactionScreen', () => {
  it('reads the ledger the coin screen already loaded, asking for nothing', () => {
    useCoinLedgerStore.setState({ data: ledger([txn()]) });
    renderWithProviders(<DuncitCoinTransactionScreen />);
    expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('+25');
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('loads the ledger when opened from a link, then shows every fact the row has', async () => {
    mockRequest.mockResolvedValue(ledger([txn({ id: 'other' }), txn()]));
    renderWithProviders(<DuncitCoinTransactionScreen />);
    expect(screen.getByTestId('coin-txn-loading')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('+25'));
    expect(screen.getByTestId('coin-txn-fact-type')).toHaveTextContent(/Earned/);
    expect(screen.getByTestId('coin-txn-fact-balance')).toHaveTextContent(/125/);
    expect(screen.getByTestId('coin-txn-fact-validTill')).toHaveTextContent(
      /day:2027-06-01T00:00:00.000Z/,
    );
    expect(screen.getByTestId('coin-txn-fact-earnedOn')).toHaveTextContent(/₹500 payment at 5%/);
    expect(screen.getByTestId('coin-txn-fact-payment')).toHaveTextContent(/pay_42/);
    expect(screen.getByTestId('coin-txn-fact-reference')).toHaveTextContent(/t1/);
  });

  it('draws a redemption with a minus and leaves out what it does not have', () => {
    useCoinLedgerStore.setState({
      data: ledger([
        txn({ type: 'DEBIT', source: 'PAYMENT_REDEEM', amount: 40, expires_at: null, reason: '' }),
      ]),
    });
    renderWithProviders(<DuncitCoinTransactionScreen />);
    expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('−40');
    expect(screen.getByTestId('coin-txn-fact-type')).toHaveTextContent(/Redeemed/);
    expect(screen.queryByTestId('coin-txn-fact-validTill')).toBeNull();
    expect(screen.queryByTestId('coin-txn-fact-earnedOn')).toBeNull();
    expect(screen.queryByTestId('coin-txn-fact-reason')).toBeNull();
  });

  it('opens a Payment support ticket already filled in with this transaction', () => {
    useCoinLedgerStore.setState({ data: ledger([txn()]) });
    renderWithProviders(<DuncitCoinTransactionScreen />);
    fireEvent.press(screen.getByTestId('coin-txn-get-help'));
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const [route, draft] = mockNavigate.mock.calls[0];
    expect(route).toBe('SupportTickets');
    expect(draft.category).toBe('PAYMENT');
    expect(draft.subject).toBe('Duncit Coin: Earned +25');
    expect(draft.message).toContain('I need help with this Duncit Coin transaction:');
    expect(draft.message).toContain('Transaction ID: t1');
    expect(draft.message).toContain('Payment reference: pay_42');
  });

  it('says the load failed and tries again on request', async () => {
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<DuncitCoinTransactionScreen />);
    await waitFor(() => expect(screen.getByTestId('coin-txn-error')).toBeOnTheScreen());
    expect(screen.getByTestId('coin-txn-error')).toHaveTextContent(
      /Could not load your Duncit Coins/,
    );
    mockRequest.mockResolvedValueOnce(ledger([txn()]));
    fireEvent.press(screen.getByTestId('coin-txn-retry'));
    await waitFor(() => expect(screen.getByTestId('coin-txn-amount')).toHaveTextContent('+25'));
  });

  it('says it cannot find a transaction outside the ledger and leads back to the coin screen', () => {
    mockTxnId = 'someone-elses';
    useCoinLedgerStore.setState({ data: ledger([txn()]) });
    renderWithProviders(<DuncitCoinTransactionScreen />);
    expect(screen.getByTestId('coin-txn-not-found')).toBeOnTheScreen();
    expect(screen.getByText('We could not find this transaction')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('coin-txn-back-to-coins'));
    expect(mockNavigate).toHaveBeenCalledWith('DuncitCoin');
  });
});
