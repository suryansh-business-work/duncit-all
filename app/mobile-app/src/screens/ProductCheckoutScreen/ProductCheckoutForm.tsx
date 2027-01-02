import { GrievanceContact } from '@/components/booking-terms/GrievanceContact';
import { WithBookingTerms } from '@/components/booking-terms/WithBookingTerms';
import {
  CheckoutSavingsCard,
  ProductOrderSummary,
  SavedAddressPicker,
} from '@/components/checkout';
import { BeforeYouPay } from '@/components/checkout/BeforeYouPay';
import { FormPageScroll } from '@/components/Field';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { formatMoney } from '@/utils/checkout-math';
import { CheckoutForm } from '@/forms/checkout';
import { buildCheckoutContact } from '@/hooks/useCheckout';

import type { ProductCheckoutActions } from './productCheckoutActions';
import type { ProductCheckoutState } from './useProductCheckoutState';

interface ProductCheckoutFormProps {
  s: ProductCheckoutState;
  actions: ProductCheckoutActions;
  breakup: NonNullable<ProductCheckoutState['breakup']>;
}

/** The priced checkout: saved address, order summary, savings and the form. */
export function ProductCheckoutForm({ s, actions, breakup }: Readonly<ProductCheckoutFormProps>) {
  const { t, checkout, payable } = s;
  const { me, isLoading } = checkout;
  return (
    <ScreenFooterProvider>
      <FormPageScroll>
        <SavedAddressPicker onPick={s.setPickedAddress} />
        <ProductOrderSummary
          lines={s.lines}
          breakup={breakup}
          subtotal={s.subtotal}
          quote={s.quote}
          shippingLoading={s.shippingLoading}
          pincodeValid={s.pincodeValid}
          onInfo={s.setInfoProductId}
          roundOff={s.roundOff}
          payable={payable}
        />
        <CheckoutSavingsCard
          code={s.couponCode}
          setCode={s.setCouponCode}
          applied={s.coupon}
          error={s.couponError}
          applying={s.applyingCoupon}
          currency={breakup.currency}
          available={checkout.availableCoupons}
          onApply={actions.applyCoupon}
          onRemove={actions.removeCoupon}
          payable={payable}
          originalTotal={breakup.total}
        />
        <WithBookingTerms productIds={s.lines.map((line) => line.product_id)}>
          {(terms) => (
            <CheckoutForm
              sheets
              initialValues={s.formInitial}
              mainAddress={me?.address ?? null}
              contact={buildCheckoutContact(me)}
              contactLoading={isLoading && !me}
              loading={s.submitting}
              errorMessage={s.error}
              dummyMode={s.dummyMode}
              gstCharged={breakup.gstPct > 0}
              // The number goes ON the button — a cart summary has usually scrolled
              // away by the time the buyer reaches it.
              payLabel={
                s.orderable
                  ? t('mweb.checkout.pay', {
                      vars: { amount: formatMoney(breakup.currency, payable) },
                    })
                  : t('mweb.shop.comingSoon')
              }
              comingSoon={!s.orderable}
              addressRequired
              shipsParcel
              deliveryStatus={s.deliveryStatus}
              onRetryDelivery={s.retryDelivery}
              beforePay={
                <>
                  <BeforeYouPay terms={terms} currency={breakup.currency} />
                  <GrievanceContact withLink />
                </>
              }
              payNote={terms ? t('bookingTerms.agree') : undefined}
              onPincodeChange={s.setDeliveryPincode}
              onSubmit={actions.submit}
            />
          )}
        </WithBookingTerms>
      </FormPageScroll>
    </ScreenFooterProvider>
  );
}
