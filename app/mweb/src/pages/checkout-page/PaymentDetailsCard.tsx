import type { ReactNode } from 'react';
import { Stack } from '@mui/material';
import type { Control } from 'react-hook-form';
import type { AvailableCoupon, CheckoutContact, CheckoutForm, CouponPreview } from './queries';
import { CheckoutFields, type PostalAddressParts } from './checkout';
import { CHECKOUT_FIELD_SX } from './checkoutFieldSx';
import PayBar from './PayBar';
import SavingsRows from './SavingsRows';
import type { CoinRedemption } from './useCoinRedemption';
import { CheckoutContactGate, useContactGate } from '../../components/checkout-gate';
import type { DeliveryQuoteStatus } from '@duncit/utils';

interface Props {
  control: Control<CheckoutForm>;
  onSubmit: () => void;
  error: string | null;
  submitting: boolean;
  total: number;
  currency: string;
  dummyMode: boolean;
  mainAddress: PostalAddressParts | null;
  hasMainAddress: boolean;
  contact: CheckoutContact | null;
  contactLoading: boolean;
  effectiveTotal: number;
  coupon: CouponPreview | null;
  couponCode: string;
  setCouponCode: (value: string) => void;
  couponError: string | null;
  applyingCoupon: boolean;
  availableCoupons: AvailableCoupon[];
  onApplyCoupon: (code?: string) => void;
  onRemoveCoupon: () => void;
  /** Absent where Duncit Coins cannot be spent (the shop checkout). */
  coins?: CoinRedemption;
  /** View only until ordering opens: Pay is shut and says "Coming soon". */
  comingSoon?: boolean;
  /** Show required markers on the invoice-address fields. */
  addressRequired?: boolean;
  /** Where the delivery quote stands — the product checkout passes it, and Pay
   * stays shut until it is READY. The pod checkout ships nothing and omits it. */
  deliveryStatus?: DeliveryQuoteStatus;
  onRetryDelivery?: () => void;
  /** Read before paying: the warnings, the "Before you pay" row and the rental-terms agreement. */
  beforePay?: ReactNode;
  /** What paying agrees to, said under the Pay button. */
  payNote?: ReactNode;
  /** Whether the bill carries GST; without it the buyer's GSTIN is not asked for. */
  gstCharged?: boolean;
  /** A pod booking sends a ticket and ships nothing; the shop checkout ships a
   * parcel, so it asks for the courier's number instead. */
  isPodBooking?: boolean;
}

export default function PaymentDetailsCard({
  control,
  onSubmit,
  error,
  submitting,
  total,
  currency,
  dummyMode,
  mainAddress,
  hasMainAddress,
  contact,
  contactLoading,
  effectiveTotal,
  coupon,
  couponCode,
  setCouponCode,
  couponError,
  applyingCoupon,
  availableCoupons,
  onApplyCoupon,
  onRemoveCoupon,
  coins,
  comingSoon = false,
  addressRequired = true,
  deliveryStatus = 'READY',
  onRetryDelivery,
  beforePay = null,
  payNote,
  gstCharged = true,
  isPodBooking = false,
}: Readonly<Props>) {
  // The server refuses a payment from an account with neither a verified email
  // nor a verified WhatsApp number. Asking here means the buyer finds out before
  // filling in a card rather than after.
  const gate = useContactGate(isPodBooking);
  const fieldSx = CHECKOUT_FIELD_SX;
  const selectMenuProps = {
    PaperProps: {
      sx: {
        mt: 1,
        '& .MuiMenuItem-root': { minHeight: 42, fontWeight: 600, borderRadius: '12px', mx: 0.75, my: 0.25 },
      },
    },
  };

  return (
    <>
      <Stack spacing={1.5} data-testid="payment-details-card">
        <SavingsRows
          coupon={{
            code: couponCode,
            setCode: setCouponCode,
            applied: coupon,
            error: couponError,
            applying: applyingCoupon,
            currency,
            available: availableCoupons,
            onApply: onApplyCoupon,
            onRemove: onRemoveCoupon,
          }}
          coins={coins}
        />
        <CheckoutFields
          control={control}
          fieldSx={fieldSx}
          dummyMode={dummyMode}
          selectMenuProps={selectMenuProps}
          mainAddress={mainAddress}
          hasMainAddress={hasMainAddress}
          contact={contact}
          contactLoading={contactLoading}
          addressRequired={addressRequired}
          gstCharged={gstCharged}
          deliveryPhone={!isPodBooking}
        />
        <CheckoutContactGate gate={gate} paying={submitting} />
        {beforePay}
      </Stack>
      <PayBar
        currency={currency}
        total={total}
        effectiveTotal={effectiveTotal}
        error={error}
        submitting={submitting}
        comingSoon={comingSoon}
        blocked={gate.blocked}
        deliveryStatus={deliveryStatus}
        onRetryDelivery={onRetryDelivery}
        onPay={() => gate.beforePay(onSubmit)}
        note={payNote}
        dummyMode={dummyMode}
      />
    </>
  );
}
