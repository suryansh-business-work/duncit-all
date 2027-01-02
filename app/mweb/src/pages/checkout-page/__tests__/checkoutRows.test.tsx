import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { BOOKING_TERMS_SDL } from '@duncit/utils';

import BeforeYouPay from '../BeforeYouPay';
import CheckoutDetailRows from '../CheckoutDetailRows';
import PayAgreeLine from '../PayAgreeLine';
import PayBar from '../PayBar';
import SavingsRows from '../SavingsRows';
import ResponsiveDialog from '../../../components/ResponsiveDialog';
import { useCheckoutBillingForm, type CheckoutBuyer } from '../useCheckoutBillingForm';
import type { CheckoutContact, CouponPreview } from '../queries';
import { fallbackT } from '../../../i18n/fallback';

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useMutation: () => [vi.fn(), { loading: false }],
}));

const scrollIntoView = vi.fn();
const originalScrollIntoView = Element.prototype.scrollIntoView;

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  Element.prototype.scrollIntoView = originalScrollIntoView;
});

const available = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `c${index}`,
    code: `SAVE${index}`,
    description: 'Money off',
    discount_pct: 10,
    min_order_amount: 0,
    scope: 'GLOBAL' as const,
  }));

function Savings({
  coupons = 0,
  error = null,
  balance,
}: Readonly<{ coupons?: number; error?: string | null; balance?: number }>) {
  const [applied, setApplied] = useState<CouponPreview | null>(null);
  const [code, setCode] = useState('');
  const [spent, setSpent] = useState(0);
  return (
    <SavingsRows
      coupon={{
        code,
        setCode,
        applied,
        error,
        applying: false,
        currency: '₹',
        available: available(coupons),
        onApply: () => setApplied({ ok: true, code, discount_amount: 10 } as CouponPreview),
        onRemove: () => setApplied(null),
      }}
      coins={
        balance === undefined
          ? undefined
          : {
              balance,
              applied: spent,
              max: balance,
              effectiveTotal: 0,
              roundOff: 0,
              taxable: 0,
              onApply: () => setSpent(balance),
              onRemove: () => setSpent(0),
            }
      }
    />
  );
}

describe('SavingsRows', () => {
  it('counts the coupons on offer in the row, and none when there are none', () => {
    const { rerender } = render(<Savings coupons={3} />);
    expect(screen.getByTestId('checkout-row-coupon')).toHaveTextContent(fallbackT('mweb.checkout.couponsAvailableMany', { count: 3 }));
    rerender(<Savings coupons={1} />);
    expect(screen.getByTestId('checkout-row-coupon')).toHaveTextContent(fallbackT('mweb.checkout.couponsAvailableOne'));
    rerender(<Savings />);
    expect(screen.queryByTestId('checkout-row-coupon-subtitle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-row-coins')).not.toBeInTheDocument();
  });

  it('marks the row when the coupon is refused', () => {
    render(<Savings error="That code has expired" />);
    expect(screen.getByTestId('checkout-row-coupon')).toHaveAttribute('data-invalid', 'true');
    expect(screen.getByTestId('checkout-row-coupon-subtitle')).toHaveTextContent('That code has expired');
  });

  it('applies from the sheet, shows the applied state in the card, and does not reopen on remove', async () => {
    render(<Savings />);
    fireEvent.click(screen.getByTestId('checkout-row-coupon'));
    const sheet = screen.getByRole('dialog', { name: /^Coupon code/ });
    fireEvent.change(within(sheet).getByTestId('coupon-input'), { target: { value: 'save10' } });
    fireEvent.click(within(sheet).getByTestId('coupon-apply'));

    expect(screen.getByTestId('coupon-applied')).toHaveTextContent('SAVE10');
    expect(screen.queryByTestId('checkout-row-coupon')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId('coupon-remove'));
    expect(screen.getByTestId('checkout-row-coupon')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('redeems coins from their sheet, with the rules beside them', async () => {
    render(<Savings balance={120} />);
    const row = screen.getByTestId('checkout-row-coins');
    expect(row).toHaveTextContent(fallbackT('mweb.coin.checkoutAvailable', { vars: { coins: 120 } }));
    fireEvent.click(row);
    const sheet = screen.getByRole('dialog', { name: /^Duncit Coins/ });
    expect(within(sheet).getByTestId('coin-terms')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByTestId('coin-apply'));

    expect(screen.getByTestId('coin-remove')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('coin-remove'));
    expect(screen.getByTestId('checkout-row-coins')).toBeInTheDocument();
  });

  it('says there are no coins to redeem, and closes a sheet on its close button', async () => {
    render(<Savings balance={0} />);
    expect(screen.getByTestId('checkout-row-coins')).toHaveTextContent(fallbackT('mweb.coin.checkoutNone'));
    fireEvent.click(screen.getByTestId('checkout-row-coins'));
    fireEvent.click(screen.getByTestId('checkout-sheet-coins-close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('checkout-row-coupon'));
    fireEvent.click(screen.getByTestId('checkout-sheet-coupon-close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

const buyer: CheckoutBuyer = {
  first_name: 'Riya',
  last_name: 'Sharma',
  email: 'riya@duncit.com',
  phone_extension: '+91',
  phone_number: '9876543210',
};

const address = { line1: '12 Main Street', line2: '', landmark: '', city: 'Pune', state: 'MH', pincode: '411001', country: 'India' };

interface HarnessProps {
  me: CheckoutBuyer;
  contact?: CheckoutContact | null;
  contactLoading?: boolean;
  deliveryPhone?: boolean;
  onPay?: () => void;
}

function Rows({ me, contact = null, contactLoading = false, deliveryPhone = true, onPay = vi.fn() }: Readonly<HarnessProps>) {
  const form = useCheckoutBillingForm(me, true);
  return (
    <>
      <CheckoutDetailRows
        control={form.control}
        fieldSx={{}}
        mainAddress={form.mainAddress}
        hasMainAddress={form.hasMainAddress}
        contact={contact}
        contactLoading={contactLoading}
        addressRequired
        deliveryPhone={deliveryPhone}
      />
      <button type="button" onClick={() => void form.handleSubmit(onPay)()}>
        pay
      </button>
    </>
  );
}

const pay = () => fireEvent.click(screen.getByText('pay'));
const closeSheet = async (id: string) => {
  fireEvent.click(screen.getByTestId(`checkout-sheet-${id}-close`));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
};

describe('CheckoutDetailRows', () => {
  const meWithAddress = { ...buyer, address };

  it('says on each row what will be sent with the payment', () => {
    render(<Rows me={meWithAddress} />);
    expect(screen.getByTestId('checkout-row-contact-subtitle')).toHaveTextContent('Riya Sharma · riya@duncit.com · +91 9876543210 · 9876543210');
    expect(screen.getByTestId('checkout-row-billing-subtitle')).toHaveTextContent(fallbackT('mweb.checkout.sameAsMain'));
    expect(screen.getByTestId('checkout-row-gst-subtitle')).toHaveTextContent(fallbackT('mweb.checkout.hasGstin'));
  });

  it('leaves the contact line out while the profile loads', () => {
    render(<Rows me={meWithAddress} contactLoading deliveryPhone={false} />);
    expect(screen.queryByTestId('checkout-row-contact-subtitle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-delivery-phone')).not.toBeInTheDocument();
  });

  it('opens the refused sheet on Pay, marks its row and focuses the field', async () => {
    const onPay = vi.fn();
    render(<Rows me={buyer} onPay={onPay} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    pay();

    const sheet = await screen.findByRole('dialog', { name: /^Billing address/ });
    const row = screen.getByTestId('checkout-row-billing');
    expect(row).toHaveAttribute('data-invalid', 'true');
    expect(screen.getByTestId('checkout-row-billing-subtitle')).toHaveTextContent(fallbackT('mweb.checkout.validation.line1Required'));
    await waitFor(() => expect(within(sheet).getByTestId('field-line1')).toHaveFocus());
    expect(onPay).not.toHaveBeenCalled();

    // A second refused Pay opens it again.
    await closeSheet('billing');
    pay();
    expect(await screen.findByRole('dialog', { name: /^Billing address/ })).toBeInTheDocument();
  });

  it('shows what was typed on the billing row', () => {
    render(<Rows me={buyer} />);
    fireEvent.click(screen.getByTestId('checkout-row-billing'));
    for (const [name, value] of [['line1', '14 Garden Lane'], ['city', 'Pune'], ['pincode', '411001']]) {
      fireEvent.change(screen.getByTestId(`field-${name}`), { target: { value } });
    }
    expect(screen.getByTestId('checkout-row-billing-subtitle')).toHaveTextContent('14 Garden Lane, Pune, 411001');
  });

  it('says in the contact sheet what is wrong with a value it only displays', async () => {
    const contact = { fullName: '123', email: 'riya@duncit.com', phoneExtension: '+91', phoneNumber: '9876543210' };
    render(<Rows me={{ ...meWithAddress, first_name: '123', last_name: '' }} contact={contact} />);
    pay();
    const sheet = await screen.findByRole('dialog', { name: /^Contact details/ });
    expect(within(sheet).getByTestId('checkout-contact-error')).toHaveTextContent(fallbackT('mweb.checkout.validation.nameInvalid'));
  });

  it('opens the GST sheet for a wrong GSTIN, and shows a typed one on the row', async () => {
    render(<Rows me={meWithAddress} />);
    fireEvent.click(screen.getByTestId('checkout-row-gst'));
    fireEvent.click(screen.getByTestId('billing-has-gstin').querySelector('input') as HTMLElement);
    fireEvent.change(screen.getByTestId('gst-section-gstin').querySelector('input') as HTMLElement, { target: { value: 'BAD' } });
    expect(screen.getByTestId('checkout-row-gst-subtitle')).toHaveTextContent('BAD');
    await closeSheet('gst');

    pay();

    const sheet = await screen.findByRole('dialog', { name: /^GST details/ });
    expect(within(sheet).getByText(fallbackT('mweb.checkout.validation.gstinInvalid'))).toBeInTheDocument();
    expect(screen.getByTestId('checkout-row-gst')).toHaveAttribute('data-invalid', 'true');
  });

  it('pays without opening anything when nothing is wrong', async () => {
    const onPay = vi.fn();
    render(<Rows me={meWithAddress} onPay={onPay} />);
    pay();
    await waitFor(() => expect(onPay).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

const terms = {
  host_names: ['Asha'],
  venue_name: 'Dek Cafe',
  venue_address: 'Lucknow',
  booked_through: 'Duncit Co',
  booked_through_address: '',
  support_email: '',
  support_phone: '',
  refund_days: 7,
  backout_deduction_pct: 15,
  min_paid_guests: 6,
  min_guests_checked_at: null,
  suppliers: [],
};

const termsMock = {
  request: { query: gql(BOOKING_TERMS_SDL), variables: () => true },
  result: { data: { bookingTerms: terms } },
  maxUsageCount: 3,
};

describe('BeforeYouPay', () => {
  it('folds the booking terms into one row and says under Pay that paying agrees to them', async () => {
    render(
      <MockedProvider mocks={[termsMock]}>
        <>
          <BeforeYouPay podId="p1" spotPrice={500} currency="₹">
            <p>rented rules</p>
          </BeforeYouPay>
          <PayAgreeLine podId="p1" />
        </>
      </MockedProvider>,
    );
    fireEvent.click(await screen.findByTestId('checkout-row-before-pay'));
    const sheet = screen.getByRole('dialog', { name: /^Before you pay/ });
    expect(within(sheet).getByTestId('booking-terms-host')).toHaveTextContent('Asha');
    // The sheet carries the heading, so the card draws none of its own.
    expect(within(within(sheet).getByTestId('booking-terms')).queryByRole('heading')).not.toBeInTheDocument();
    expect(within(sheet).getAllByRole('heading', { level: 2 })).toHaveLength(1);
    expect(within(sheet).getByText('rented rules')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-pay-agree')).toHaveTextContent(fallbackT('bookingTerms.agree'));
  });

  it('is absent with nothing to read, and present for rented items alone', () => {
    const { rerender } = render(
      <MockedProvider mocks={[]}>
        <BeforeYouPay currency="₹" />
      </MockedProvider>,
    );
    expect(screen.queryByTestId('checkout-row-before-pay')).not.toBeInTheDocument();
    rerender(
      <MockedProvider mocks={[]}>
        <BeforeYouPay currency="₹" hasMore />
      </MockedProvider>,
    );
    expect(screen.getByTestId('checkout-row-before-pay')).toBeInTheDocument();
  });
});

describe('PayBar', () => {
  it('puts what paying agrees to under the button, and pays', () => {
    const onPay = vi.fn();
    render(
      <PayBar currency="₹" total={500} effectiveTotal={500} error={null} submitting={false} comingSoon={false} blocked={false} deliveryStatus="READY" onPay={onPay} note={<span>agree first</span>} />,
    );
    expect(screen.getByTestId('checkout-pay-bar')).toHaveTextContent('agree first');
    expect(screen.getByTestId('checkout-pay-bar')).toHaveTextContent(fallbackT('mweb.checkout.razorpayNote'));
    expect(screen.getByTestId('checkout-pay-bar')).toHaveTextContent(fallbackT('mweb.checkout.receiptNote'));
    fireEvent.click(screen.getByTestId('checkout-submit'));
    expect(onPay).toHaveBeenCalledTimes(1);
  });

  it('says no money moves on the dummy gateway', () => {
    render(
      <PayBar currency="₹" total={500} effectiveTotal={500} error={null} submitting={false} comingSoon={false} blocked={false} deliveryStatus="READY" onPay={vi.fn()} dummyMode />,
    );
    expect(screen.getByTestId('checkout-pay-bar')).toHaveTextContent(fallbackT('mweb.checkout.dummyGatewayNote'));
    expect(screen.getByTestId('checkout-pay-bar')).not.toHaveTextContent(fallbackT('mweb.checkout.razorpayNote'));
  });
});

describe('ResponsiveDialog as a sheet', () => {
  const sheet = (props: Partial<Parameters<typeof ResponsiveDialog>[0]>) => (
    <ResponsiveDialog bottomSheetOnly open onClose={vi.fn()} testId="sheet" {...props}>
      <input aria-label="inside" />
    </ResponsiveDialog>
  );

  it('is named by its title', () => {
    render(sheet({ title: 'Billing address' }));
    expect(screen.getByRole('dialog', { name: 'Billing address' })).toBeInTheDocument();
  });

  it('carries no label without a title', () => {
    render(sheet({}));
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-labelledby');
  });

  it('holds a shut sheet’s content out of sight, ready for when it opens', () => {
    render(sheet({ open: false }));
    expect(screen.getByLabelText('inside')).not.toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps a shut centred dialog’s content mounted only when asked to', () => {
    const shut = { open: false, bottomSheetOnly: false, desktopOnly: true };
    const { rerender } = render(sheet(shut));
    expect(screen.queryByLabelText('inside')).not.toBeInTheDocument();
    rerender(sheet({ ...shut, keepMounted: true }));
    expect(screen.getByLabelText('inside')).toBeInTheDocument();
  });
});
