/**
 * Loyalty > Virtual Gift Cards > one card — the card and its artwork, who bought
 * it, who it was for and who redeemed it, the payment behind it, its ledger and
 * the coin credit its redemption wrote; plus the record-page states.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { GiftCardDetailPage } from '../../src/pages/gift-cards/virtual';
import { renderWithProviders } from '../testkit';
import { giftCardCurrencyMock, makeGiftCardTxn } from '../mocks/gift-card.mock';
import {
  makeDetailCard,
  makeDetailPayment,
  makeVirtualDetail,
  virtualDetailErrorMock,
  virtualDetailMock,
} from '../mocks/virtual-detail.mock';

const PATH = '/gift-cards/virtual/cards/:id';
const ENTRY = '/gift-cards/virtual/cards/gc-1';
const fact = (label: string) =>
  screen.getAllByTestId('info-row').find((row) => row.firstChild?.textContent === label) as HTMLElement;

const open = (detail = makeVirtualDetail(), currency = giftCardCurrencyMock('$')) =>
  renderWithProviders(<GiftCardDetailPage />, { path: PATH, entry: ENTRY, mocks: [virtualDetailMock('gc-1', detail), currency] });

describe('GiftCardDetailPage — a live card bought for someone else', () => {
  it('shows the card, its artwork, its people and its ledger in the currency it was charged in', async () => {
    open();

    expect(await screen.findByRole('heading', { name: 'DUN-GC-7Q2X' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All virtual cards' })).toHaveAttribute('href', '/gift-cards/virtual/cards');
    expect(screen.getByText('Active', { selector: '.MuiChip-label' })).toBeInTheDocument();
    // The payment was charged in ₹, so the finance setting ($) does not apply.
    expect(fact('Amount')).toHaveTextContent('₹1,500');
    expect(fact('Balance')).toHaveTextContent('₹1,500');
    expect(fact('Theme')).toHaveTextContent('Sports · CATEGORY');
    expect(fact('Redeemed')).toHaveTextContent('Not redeemed yet');
    expect(fact('Message')).toHaveTextContent('Happy birthday, Meera!');
    expect(screen.getByRole('img', { name: 'Front of the card' })).toHaveAttribute(
      'src',
      'https://cdn.duncit.com/gift/sports-front.jpg',
    );
    expect(screen.getByRole('img', { name: 'Back of the card' })).toBeInTheDocument();

    expect(fact('Bought by')).toHaveTextContent('Asha Raoasha@duncit.com');
    expect(fact('Buyer phone')).toHaveTextContent('+919876543210');
    expect(fact('For')).toHaveTextContent('Meerameera@duncit.com');
    expect(fact('Redeemed by')).toHaveTextContent('Not redeemed yet');

    const issue = screen.getByTestId('ledger-gct-1');
    expect(issue).toHaveTextContent('₹1,500 · Asha Rao');
    expect(issue).toHaveTextContent('balance after ₹1,500');
    expect(screen.getByTestId('coin-credit-none')).toBeInTheDocument();
    expect(fact('Total charged')).toHaveTextContent('₹1,500');
  });
});

describe('GiftCardDetailPage — a redeemed self-purchase', () => {
  it('names the redeemer, falls back on emails, and shows the coins the redemption credited', async () => {
    const detail = makeVirtualDetail({
      card: makeDetailCard({
        status: 'REDEEMED',
        balance: 0,
        redeemed: true,
        redeemed_at: '2026-08-05T10:00:00.000Z',
        recipient_email: '',
        recipient_name: '',
        purchaser_name: '',
        redeemer_name: 'Ravi Kumar',
        redeemer_email: '',
        scope_name: '',
        scope_type: 'SHOP',
        scope_image_front_url: '',
        message: '',
      }),
      payment: makeDetailPayment({ currency_symbol: '', user_phone: null }),
      transactions: [
        makeGiftCardTxn({ id: 'gct-2', type: 'REDEEM', amount: 1500, balance_after: 0, user_name: '', user_email: 'ravi@duncit.com' }),
      ],
      coin_credit: {
        id: 'ct-9',
        user_id: 'u-2',
        amount: 1500,
        balance_after: 2100,
        reason: 'Gift card DUN-GC-7Q2X',
        created_at: '2026-08-05T10:00:00.000Z',
      },
    });
    open(detail);

    expect(await screen.findByRole('heading', { name: 'DUN-GC-7Q2X' })).toBeInTheDocument();
    // The status chip and the ledger's redemption row both read Redeemed.
    expect(screen.getAllByText('Redeemed', { selector: '.MuiChip-label' })).toHaveLength(2);
    // No symbol on the payment: the finance setting ($) prices the card.
    expect(fact('Amount')).toHaveTextContent('$1,500');
    expect(fact('Balance')).toHaveTextContent('$0');
    expect(fact('Theme')).toHaveTextContent('Shop · SHOP');
    expect(fact('Redeemed')).not.toHaveTextContent('Not redeemed yet');
    expect(fact('Message')).toHaveTextContent('—');
    expect(screen.queryByRole('img', { name: 'Front of the card' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Back of the card' })).toBeInTheDocument();

    expect(fact('Bought by')).toHaveTextContent('—asha@duncit.com');
    expect(fact('Buyer phone')).toHaveTextContent('—');
    expect(fact('For')).toHaveTextContent('The buyer (no recipient was given)');
    expect(fact('Redeemed by')).toHaveTextContent('Ravi Kumar—');
    expect(screen.getByTestId('ledger-gct-2')).toHaveTextContent('Redeemed$1,500 · ravi@duncit.com');
    expect(fact('Coins credited')).toHaveTextContent('1,500');
    expect(fact('Member balance after')).toHaveTextContent('2,100');
  });

  it('says the card uses the standard design and has no ledger rows, priced in ₹ when nothing names a currency', async () => {
    const detail = makeVirtualDetail({
      card: makeDetailCard({ scope_image_front_url: '', scope_image_back_url: '' }),
      payment: null,
      transactions: [],
    });
    open(detail, giftCardCurrencyMock(''));

    expect(await screen.findByRole('heading', { name: 'DUN-GC-7Q2X' })).toBeInTheDocument();
    expect(
      screen.getByText('This card uses the standard design — its category had no card artwork.'),
    ).toBeInTheDocument();
    expect(screen.getByText('No ledger rows yet.')).toBeInTheDocument();
    expect(screen.getByText('The payment record for this card was not found.')).toBeInTheDocument();
    expect(fact('Amount')).toHaveTextContent('₹1,500');
    expect(fact('Buyer phone')).toHaveTextContent('—');
  });
});

describe('GiftCardDetailPage — states', () => {
  it('says a card that answers empty does not exist', async () => {
    renderWithProviders(<GiftCardDetailPage />, { path: PATH, entry: ENTRY, mocks: [virtualDetailMock('gc-1', null)] });
    expect(await screen.findByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('says a card the server reports as NOT_FOUND does not exist, with no retry', async () => {
    renderWithProviders(<GiftCardDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [virtualDetailErrorMock('gc-1', 'NOT_FOUND')],
    });
    expect(await screen.findByText('This record does not exist, or it was removed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('treats a missing id as a missing record', () => {
    renderWithProviders(<GiftCardDetailPage />, { path: '/', entry: '/' });
    expect(screen.getByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('offers a retry when the read fails, and shows the card once it answers', async () => {
    renderWithProviders(<GiftCardDetailPage />, {
      path: PATH,
      entry: ENTRY,
      mocks: [virtualDetailErrorMock('gc-1'), virtualDetailMock('gc-1')],
    });
    const alert = await screen.findByText('This could not be loaded. Please try again.');
    fireEvent.click(within(alert.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'DUN-GC-7Q2X' })).toBeInTheDocument();
  });
});
