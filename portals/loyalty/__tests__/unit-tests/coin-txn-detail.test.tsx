/**
 * Loyalty > Duncit Coin > Transactions > one row — the coins and the balance
 * they left, whose balance and why, the event behind it, and when its unspent
 * coins lapse; plus the record-page states.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { CoinTransactionDetailPage } from '../../src/pages/duncit-coin';
import { renderWithProviders } from '../testkit';
import { coinCurrencyMock } from '../mocks/coin.mock';
import { coinTxnDetailErrorMock, coinTxnDetailMock, makeCoinTxnDetail } from '../mocks/coin-txn-detail.mock';

const PATH = '/duncit-coin/transactions/:id';
const ENTRY = '/duncit-coin/transactions/txn-1';
const fact = (label: string) =>
  screen.getAllByTestId('info-row').find((row) => row.firstChild?.textContent === label) as HTMLElement;

const open = (txn = makeCoinTxnDetail()) =>
  renderWithProviders(<CoinTransactionDetailPage />, {
    path: PATH,
    entry: ENTRY,
    mocks: [coinTxnDetailMock('txn-1', txn), coinCurrencyMock('₹')],
  });

describe('CoinTransactionDetailPage — a purchase reward', () => {
  it('shows the credit, the payment and pod it came from, the member and when the coins lapse', async () => {
    open();

    expect(await screen.findByRole('heading', { name: '+25 coins' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All transactions' })).toHaveAttribute('href', '/duncit-coin/transactions');
    expect(screen.getByText('Earned', { selector: '.MuiChip-label' })).toBeInTheDocument();
    expect(fact('Source')).toHaveTextContent('Purchase reward');
    expect(fact('Coins')).toHaveTextContent('25');
    expect(fact('Balance After')).toHaveTextContent('145');
    expect(fact('Typed by')).toHaveTextContent('Automatic — no person typed this');
    expect(fact('Ledger id')).toHaveTextContent('txn-1');
    expect(fact('Reason')).toHaveTextContent('—');

    expect(fact('Payment')).toHaveTextContent('pay_9f2');
    expect(fact('Order Total')).toHaveTextContent('₹500');
    expect(fact('Earn rate')).toHaveTextContent('5%');
    expect(fact('Earned on')).toHaveTextContent('₹500');
    expect(fact('Pod')).toHaveTextContent('Sunday Badminton · sunday-badminton');

    expect(fact('User')).toHaveTextContent('Asha Rao');
    expect(fact('Email')).toHaveTextContent('asha@duncit.com');
    expect(fact('Account id')).toHaveTextContent('u-1');
    expect(fact('Expires')).not.toHaveTextContent('Never');
    expect(fact('Still unspent')).toHaveTextContent('25');
  });
});

describe('CoinTransactionDetailPage — other kinds of row', () => {
  it('shows a deduction typed by an admin, with the referral, gift card, backout and rating ids behind it', async () => {
    open(
      makeCoinTxnDetail({
        type: 'DEBIT',
        amount: 40,
        source: 'ADMIN_DEDUCT',
        admin_name: 'Neha Ops',
        reason: 'Duplicate grant reversed',
        payment_id: '',
        earn_pct: 0,
        spend_amount: 0,
        pods: [],
        referral_id: 'ref-7',
        gift_card_id: 'gc-3',
        backout_id: 'bo-2',
        feedback_id: 'fb-5',
        expires_at: null,
        remaining: 0,
        user_name: '',
        user_email: '',
      }),
    );

    expect(await screen.findByRole('heading', { name: '-40 coins' })).toBeInTheDocument();
    expect(screen.getByText('Redeemed', { selector: '.MuiChip-label' })).toBeInTheDocument();
    expect(fact('Source')).toHaveTextContent('Admin deduction');
    expect(fact('Typed by')).toHaveTextContent('Neha Ops');
    expect(fact('Reason')).toHaveTextContent('Duplicate grant reversed');
    expect(screen.queryByText('Payment')).not.toBeInTheDocument();
    expect(screen.queryByText('Earn rate')).not.toBeInTheDocument();
    expect(fact('Referral')).toHaveTextContent('ref-7');
    expect(fact('Gift card')).toHaveTextContent('gc-3');
    expect(fact('Backout request')).toHaveTextContent('bo-2');
    expect(fact('Pod rating')).toHaveTextContent('fb-5');
    expect(fact('User')).toHaveTextContent('—');
    expect(fact('Email')).toHaveTextContent('—');
    expect(fact('Expires')).toHaveTextContent('Never');
    expect(fact('Still unspent')).toHaveTextContent('0');
  });

  it('says a row tied to nothing has no origin, and names a source it does not know by its code', async () => {
    open(
      makeCoinTxnDetail({ source: 'LEGACY_IMPORT', payment_id: '', earn_pct: 0, spend_amount: 0, pods: [] }),
    );

    expect(await screen.findByRole('heading', { name: '+25 coins' })).toBeInTheDocument();
    expect(screen.getByTestId('coin-txn-no-origin')).toHaveTextContent(
      'Not tied to a payment, referral, gift card, backout or rating.',
    );
    expect(fact('Source')).toHaveTextContent('LEGACY_IMPORT');
    expect(screen.getAllByText('LEGACY_IMPORT')).toHaveLength(2);
  });
});

describe('CoinTransactionDetailPage — states', () => {
  it('says a row that answers empty does not exist', async () => {
    renderWithProviders(<CoinTransactionDetailPage />, { path: PATH, entry: ENTRY, mocks: [coinTxnDetailMock('txn-1', null)] });
    expect(await screen.findByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('says a row the server reports as NOT_FOUND does not exist', async () => {
    renderWithProviders(<CoinTransactionDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [coinTxnDetailErrorMock('txn-1', 'NOT_FOUND')],
    });
    expect(await screen.findByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('treats a missing id as a missing record', () => {
    renderWithProviders(<CoinTransactionDetailPage />, { path: '/', entry: '/' });
    expect(screen.getByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('offers a retry when the read fails, and shows the row once it answers', async () => {
    renderWithProviders(<CoinTransactionDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [coinTxnDetailErrorMock('txn-1'), coinTxnDetailMock('txn-1')],
    });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: '+25 coins' })).toBeInTheDocument();
  });
});
