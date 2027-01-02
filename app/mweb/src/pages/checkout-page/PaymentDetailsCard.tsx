import type { ReactNode } from 'react';
import { Alert, Card, CardContent, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import { DuncitButton } from '@duncit/buttons';
import SectionHeader from '../../components/SectionHeader';
import type { Control } from 'react-hook-form';
import type { AvailableCoupon, CheckoutContact, CheckoutForm, CouponPreview } from './queries';
import { CheckoutFields, type PostalAddressParts } from './checkout';
import { CHECKOUT_FIELD_SX } from './checkoutFieldSx';
import CouponField from './CouponField';
import CoinTerms from '../../components/CoinTerms';
import CoinRedeemField from './CoinRedeemField';
import type { CoinRedemption } from './useCoinRedemption';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney } from './checkoutMath';
import { CheckoutContactGate, useContactGate } from '../../components/checkout-gate';
import type { DeliveryQuoteStatus } from '@duncit/utils';
import DeliveryQuoteNotice, { DELIVERY_QUOTE_NOTICE_ID } from './DeliveryQuoteNotice';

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
  /** Shown right above Pay — the rental-terms agreement, so it is the last thing read before paying. */
  beforePay?: ReactNode;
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
  gstCharged = true,
  isPodBooking = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const discounted = effectiveTotal < total;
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
    <Card data-testid="payment-details-card" sx={{ flex: 1 }}>
      <CardContent sx={{ p: 2 }}>
        <SectionHeader testId="payment-details-header" title={t('mweb.checkout.paymentDetails')} />
        <Stack spacing={2} sx={{ mt: 2 }}>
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
          <Divider />
          <CouponField
            code={couponCode}
            setCode={setCouponCode}
            applied={coupon}
            error={couponError}
            applying={applyingCoupon}
            currency={currency}
            available={availableCoupons}
            onApply={onApplyCoupon}
            onRemove={onRemoveCoupon}
          />
          {coins && (
            <>
              <Divider />
              <CoinRedeemField coins={coins} />
              <CoinTerms place="checkout" />
            </>
          )}
          {error && <Alert data-testid="checkout-error" severity="error">{error}</Alert>}
          {discounted && (
            <Typography data-testid="payment-details-card-savings" variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
              <s>{formatMoney(currency, total)}</s> &nbsp;
              {t('mweb.checkout.youSave', {
                vars: { amount: formatMoney(currency, total - effectiveTotal) },
              })}
            </Typography>
          )}
          <CheckoutContactGate gate={gate} paying={submitting} />
          <DeliveryQuoteNotice status={deliveryStatus} onRetry={onRetryDelivery} />
          {beforePay}
          <DuncitButton
            data-testid="checkout-submit"
            variant="contained"
            size="large"
            startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <LockIcon />}
            onClick={() => gate.beforePay(onSubmit)}
            disabled={comingSoon || submitting || total <= 0 || gate.blocked || deliveryStatus !== 'READY'}
            aria-describedby={deliveryStatus === 'READY' ? undefined : DELIVERY_QUOTE_NOTICE_ID}
            sx={{ minHeight: 52 }}
          >
            {submitting && t('mweb.checkout.processing')}
            {!submitting && comingSoon && t('mweb.shop.comingSoon')}
            {!submitting && !comingSoon && t('mweb.checkout.pay', { vars: { amount: formatMoney(currency, effectiveTotal) } })}
          </DuncitButton>
          <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary' }}>
            {t('mweb.checkout.receiptNote')}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
