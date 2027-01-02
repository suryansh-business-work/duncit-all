import { act, fireEvent, screen } from '@testing-library/react-native';

import { WalletScreen } from '@/screens/WalletScreen';
import { useWallet } from '@/hooks/useWallet';
import { fallbackT } from '@/i18n/fallback';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
jest.mock('@/hooks/useWallet', () => ({ useWallet: jest.fn() }));
interface MockDialogProps {
  open: boolean;
  onDone: () => void;
  onClose: () => void;
}
jest.mock('@/components/wallet/WithdrawDialog', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return {
    WithdrawDialog: ({ open, onDone, onClose }: Readonly<MockDialogProps>) =>
      open ? (
        <>
          <V testID="mock-withdraw" />
          <V testID="mock-withdraw-done" onTouchEnd={onDone} />
          <V testID="mock-withdraw-close" onTouchEnd={onClose} />
        </>
      ) : null,
  };
});

// The dialog has its own coverage; here only that the row opens and closes it.
jest.mock('@/components/wallet/StatementDialog', () => {
  const { View: V } = jest.requireActual('react-native');
  return {
    StatementDialog: ({ onClose }: Readonly<{ onClose: () => void }>) => (
      <V testID="mock-statement" onTouchEnd={onClose} />
    ),
  };
});

interface MockCycleProps {
  choice: string | null;
  fallback: string;
  onSaved: () => void;
}
// The card itself is tested in PayoutCycleCard.test.tsx; here only what the screen hands it.
jest.mock('@/components/wallet/PayoutCycleCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    PayoutCycleCard: ({ choice, fallback, onSaved }: Readonly<MockCycleProps>) => (
      <T testID="mock-cycle" onPress={onSaved}>{`${choice ?? 'DEFAULT'}/${fallback}`}</T>
    ),
  };
});

const mockedUse = useWallet as jest.Mock;

const wallet = {
  balance: 1500,
  currency_symbol: '₹',
  payout_mode: 'IMMEDIATE',
  payout_mode_choice: 'IMMEDIATE',
  default_payout_mode: 'WEEKLY',
  next_payout_at: '2026-06-20T00:00:00Z',
  // Eligibility is the server's call (role-wise Minimum Withdrawal Amount).
  can_withdraw: true,
  min_withdrawal_amount: 0,
};
const transactions = [
  {
    id: 't1',
    type: 'CREDIT',
    amount: 1500,
    source: 'POD_COMPLETION',
    reason: 'Payout',
    created_at: '2026-06-13',
  },
  {
    id: 't2',
    type: 'DEBIT',
    amount: 500,
    source: 'WITHDRAWAL',
    reason: '',
    created_at: 'bad-date',
  },
];
const withdrawals = [
  {
    id: 'w1',
    amount: 500,
    status: 'PENDING',
    payout_method: 'UPI',
    scheduled_for: '2026-06-20',
    reject_reason: '',
    created_at: '2026-06-13',
  },
  {
    id: 'w2',
    amount: 300,
    status: 'REJECTED',
    payout_method: 'IMPS',
    scheduled_for: '2026-06-20',
    reject_reason: 'Bad account',
    created_at: '2026-06-13',
  },
  {
    id: 'w3',
    amount: 200,
    status: 'WEIRD',
    payout_method: 'NEFT',
    scheduled_for: '2026-06-20',
    reject_reason: '',
    created_at: '2026-06-13',
  },
];

const api = (over: Record<string, unknown> = {}) => ({
  wallet,
  transactions,
  withdrawals,
  isLoading: false,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});

beforeEach(() => jest.clearAllMocks());

describe('WalletScreen', () => {
  it('shows the loading spinner before the wallet arrives', () => {
    mockedUse.mockReturnValue(
      api({ wallet: null, transactions: [], withdrawals: [], isLoading: true }),
    );
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('wallet-loading')).toBeOnTheScreen();
  });

  it('renders the balance, withdrawals and transactions, then opens + refetches on withdraw', () => {
    const hookApi = api();
    mockedUse.mockReturnValue(hookApi);
    renderWithProviders(<WalletScreen />);
    expect(screen.getByText('₹1500.00')).toBeOnTheScreen();
    expect(screen.getByText('Bad account', { exact: false })).toBeOnTheScreen();
    expect(screen.getByText('WEIRD')).toBeOnTheScreen();
    expect(screen.getByTestId('wallet-withdraw').props['aria-disabled']).toBe(false);
    fireEvent.press(screen.getByTestId('wallet-withdraw'));
    expect(screen.getByTestId('mock-withdraw')).toBeOnTheScreen();
    fireEvent(screen.getByTestId('mock-withdraw-close'), 'touchEnd');
    expect(screen.queryByTestId('mock-withdraw')).toBeNull();
    fireEvent.press(screen.getByTestId('wallet-withdraw'));
    fireEvent(screen.getByTestId('mock-withdraw-done'), 'touchEnd');
    expect(hookApi.refetch).toHaveBeenCalled();
  });

  it('opens the statement download from its own row', () => {
    mockedUse.mockReturnValue(api());
    renderWithProviders(<WalletScreen />);
    const row = screen.getByTestId('wallet-statement');
    expect(row).toHaveTextContent(fallbackT('withdraw.statement.title'), { exact: false });
    expect(screen.queryByTestId('mock-statement')).toBeNull();
    fireEvent.press(row);
    fireEvent(screen.getByTestId('mock-statement'), 'touchEnd');
    expect(screen.queryByTestId('mock-statement')).toBeNull();
  });

  it("hands the cycle card the person's choice and Duncit's default, and reloads the wallet once it is saved", () => {
    const hookApi = api();
    mockedUse.mockReturnValue(hookApi);
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('mock-cycle')).toHaveTextContent('IMMEDIATE/WEEKLY');
    fireEvent.press(screen.getByTestId('mock-cycle'));
    expect(hookApi.refetch).toHaveBeenCalledTimes(1);
  });

  it('shows no cycle card before the wallet arrives', () => {
    mockedUse.mockReturnValue(api({ wallet: null, isLoading: true }));
    renderWithProviders(<WalletScreen />);
    expect(screen.queryByTestId('mock-cycle')).toBeNull();
  });

  it('shows a paid withdrawal’s payment id and bank reference on its row, and none on the others', () => {
    const paid = {
      id: 'w9',
      amount: 700,
      status: 'PAID',
      payout_method: 'IMPS',
      scheduled_for: '2026-06-20',
      reject_reason: '',
      created_at: '2026-06-13',
      razorpay_payout_id: 'pout_Q1',
      payout_utr: 'UTR77',
    };
    mockedUse.mockReturnValue(api({ withdrawals: [paid, ...withdrawals] }));
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('wallet-withdrawal-row-w9-payment-id')).toBeOnTheScreen();
    expect(screen.getByTestId('wallet-withdrawal-row-w9-utr')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-withdrawal-row-w1-payment-id')).toBeNull();
    expect(screen.queryByTestId('wallet-withdrawal-row-w1-utr')).toBeNull();
  });

  it('disables withdraw and shows empty states with a zero balance', () => {
    mockedUse.mockReturnValue(
      api({
        wallet: { ...wallet, balance: 0, payout_mode: 'WEEKLY', can_withdraw: false },
        transactions: [],
        withdrawals: [],
      }),
    );
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('wallet-no-withdrawals')).toBeOnTheScreen();
    expect(screen.getByTestId('wallet-no-transactions')).toBeOnTheScreen();
    // DuncitButton reports its state as `aria-disabled` and drops its press
    // handler; RNTL's fireEvent.press would still bubble to the composite's
    // onPress prop, so the disabled state is asserted directly.
    expect(screen.getByTestId('wallet-withdraw').props['aria-disabled']).toBe(true);
    expect(screen.queryByTestId('mock-withdraw')).toBeNull();
  });

  it('blocks withdraw when the server says the balance is under the minimum', () => {
    mockedUse.mockReturnValue(
      api({ wallet: { ...wallet, can_withdraw: false, min_withdrawal_amount: 2000 } }),
    );
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('wallet-withdraw').props['aria-disabled']).toBe(true);
    expect(screen.getByTestId('wallet-minimum-notice')).toBeOnTheScreen();
  });

  it('keeps the screen up when a refetch fails, and tolerates an unknown payout mode', async () => {
    const hookApi = api({
      wallet: { ...wallet, payout_mode: 'OTHER' },
      refetch: jest.fn().mockRejectedValue(new Error('x')),
    });
    mockedUse.mockReturnValue(hookApi);
    renderWithProviders(<WalletScreen />);
    fireEvent.press(screen.getByTestId('wallet-withdraw'));
    await act(async () => {
      fireEvent(screen.getByTestId('mock-withdraw-done'), 'touchEnd');
      fireEvent.press(screen.getByTestId('mock-cycle'));
      await Promise.resolve();
    });
    expect(hookApi.refetch).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('wallet-screen')).toBeOnTheScreen();
  });

  it('shows what an earning was made of, offers its statement, and says what is held', () => {
    const earning = {
      id: 't9',
      type: 'CREDIT',
      amount: 900,
      source: 'POD_COMPLETION',
      reason: 'Payout',
      created_at: '2026-06-13',
      reference: 'REF-9',
      status: 'CREDITED',
      pod_title: 'Sunday Jam',
      payout_kind: 'HOST_PAYMENT',
      gross_amount: 1000,
      deductions: [{ type: 'COMMISSION', pct: 10, amount: 100 }],
      has_payout_statement: true,
    };
    mockedUse.mockReturnValue(
      api({
        wallet: {
          ...wallet,
          on_hold_amount: 250,
          pending_payouts_amount: 0,
          verified_payout_accounts: [],
        },
        transactions: [earning, ...transactions],
      }),
    );
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('wallet-txn-row-t9-amount')).toHaveTextContent('+₹900.00');
    expect(screen.getByTestId('wallet-txn-row-t9-status')).toHaveTextContent(
      fallbackT('withdraw.ledger.status.CREDITED'),
    );
    expect(screen.getByText(fallbackT('withdraw.ledger.kind.HOST_PAYMENT'))).toBeOnTheScreen();
    expect(screen.getByText('Sunday Jam')).toBeOnTheScreen();
    expect(screen.getByText('₹1000.00')).toBeOnTheScreen();
    expect(screen.getByText('−₹100.00')).toBeOnTheScreen();
    expect(screen.getByTestId('wallet-txn-row-t9-statement')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-txn-row-t1-statement')).toBeNull();
    expect(screen.queryByTestId('wallet-txn-row-t9-commission-invoice')).toBeNull();
    expect(screen.getByTestId('wallet-hold-onHold')).toHaveTextContent('₹250.00', { exact: false });
    expect(screen.getByTestId('wallet-hold-account')).toHaveTextContent(
      fallbackT('withdraw.ledger.account.none'),
    );
  });

  it('offers the commission invoice on a product-sale earning that has one', () => {
    const sale = { ...transactions[0], id: 't8', commission_invoice_release_id: 'r9' };
    mockedUse.mockReturnValue(api({ transactions: [sale, ...transactions] }));
    renderWithProviders(<WalletScreen />);
    expect(screen.getByTestId('wallet-txn-row-t8-commission-invoice')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-txn-row-t1-commission-invoice')).toBeNull();
  });
});
