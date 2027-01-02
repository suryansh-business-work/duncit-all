/** The purchase confirmation: the gift icon, the receipt and its invoice, and
 * Home and the next place to go pinned to the foot. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GiftCardSuccessCard from '../GiftCardSuccessCard';

const navigate = vi.hoisted(() => vi.fn());
const invoice = vi.hoisted(() => ({ load: vi.fn(), loading: false, save: vi.fn() }));

vi.mock('react-router', async (actual) => ({
  ...(await actual<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));
vi.mock('@apollo/client/react', () => ({
  useLazyQuery: () => [invoice.load, { loading: invoice.loading }],
}));
vi.mock('@duncit/utils', async (actual) => ({
  ...(await actual<typeof import('@duncit/utils')>()),
  downloadBase64File: invoice.save,
}));
vi.mock('../../../utils/dateFormat', () => ({ useDateFormat: () => ({ formatDateTime: (v: string) => `on ${v}` }) }));

const base = {
  id: 'p1',
  payment_id: 'pay_1',
  invoice_no: 'INV/27 1',
  total: 500,
  currency_symbol: '₹',
  paid_at: '2027-01-01',
  created_at: '2026-12-31',
};

const mount = (printed: boolean, payment: object = base) =>
  render(
    <MemoryRouter>
      <GiftCardSuccessCard payment={payment as never} gift={false} recipientEmail="" printed={printed} />
    </MemoryRouter>,
  );

const pinned = () => screen.getByTestId('gift-card-success-bar');
const download = () => fireEvent.click(screen.getByTestId('gift-card-download-invoice'));

describe('GiftCardSuccessCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invoice.loading = false;
  });

  it('shows a gift icon announced as success, and rolls the amount paid into place', () => {
    mount(false);
    expect(screen.getByRole('img', { name: 'Payment successful' })).toContainElement(
      screen.getByTestId('CardGiftcardRoundedIcon'),
    );
    expect(screen.queryByTestId('payment-lottie-success')).toBeNull();
    expect(screen.getByTestId('rolling-digits')).toBeInTheDocument();
    expect(screen.getByText(/₹500/)).toBeInTheDocument();
  });

  it('lists when it was paid, the invoice number and the payment id', () => {
    mount(false);
    expect(screen.getByText('on 2027-01-01')).toBeInTheDocument();
    expect(screen.getByText('INV/27 1')).toBeInTheDocument();
    expect(screen.getByText('pay_1')).toBeInTheDocument();
  });

  it('falls back to the created date and a dash when the payment has no paid date or invoice number', () => {
    mount(false, { ...base, paid_at: null, invoice_no: null });
    expect(screen.getByText('on 2026-12-31')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('saves the invoice PDF under its number', async () => {
    invoice.load.mockResolvedValueOnce({ data: { paymentInvoicePdfBase64: 'UERG' } });
    mount(false);
    download();
    await waitFor(() => expect(invoice.save).toHaveBeenCalledWith('UERG', 'invoice-INV-27-1.pdf', 'application/pdf'));
    expect(invoice.load).toHaveBeenCalledWith({ variables: { id: 'p1' } });
    expect(screen.queryByTestId('gift-card-invoice-error')).toBeNull();
  });

  it('names the file by the payment id when there is no invoice number', async () => {
    invoice.load.mockResolvedValueOnce({ data: { paymentInvoicePdfBase64: 'UERG' } });
    mount(false, { ...base, invoice_no: null });
    download();
    await waitFor(() => expect(invoice.save).toHaveBeenCalledWith('UERG', 'invoice-pay_1.pdf', 'application/pdf'));
  });

  it('says so when no invoice comes back', async () => {
    invoice.load.mockResolvedValueOnce({ data: {} });
    mount(false);
    download();
    expect(await screen.findByTestId('gift-card-invoice-error')).toBeInTheDocument();
    expect(invoice.save).not.toHaveBeenCalled();
  });

  it('holds the button while the invoice is being prepared', () => {
    invoice.loading = true;
    mount(false);
    expect(screen.getByTestId('gift-card-download-invoice')).toBeDisabled();
  });

  it('pins Home and my cards, with the orders link still on the page', () => {
    mount(false);
    expect(pinned().contains(screen.getByTestId('gift-card-success-home'))).toBe(true);
    expect(pinned().contains(screen.getByTestId('gift-card-success-my-cards'))).toBe(true);
    expect(pinned().contains(screen.getByTestId('gift-card-success-orders'))).toBe(false);

    fireEvent.click(screen.getByTestId('gift-card-success-my-cards'));
    expect(navigate).toHaveBeenLastCalledWith('/gift-cards?selectedtab=mycards', { replace: true });
    fireEvent.click(screen.getByTestId('gift-card-success-orders'));
    expect(navigate).toHaveBeenLastCalledWith('/gift-cards?selectedtab=orders', { replace: true });
    fireEvent.click(screen.getByTestId('gift-card-success-home'));
    expect(navigate).toHaveBeenLastCalledWith('/');
  });

  it('pins the orders link for a printed order, which has no card to show yet', () => {
    mount(true);
    expect(pinned().contains(screen.getByTestId('gift-card-success-orders'))).toBe(true);
    expect(screen.queryByTestId('gift-card-success-my-cards')).toBeNull();

    fireEvent.click(screen.getByTestId('gift-card-success-orders'));
    expect(navigate).toHaveBeenLastCalledWith('/gift-cards?selectedtab=orders', { replace: true });
  });
});
