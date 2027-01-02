import type { ParsedIssue } from '@duncit/errors';

import { CheckoutDisclosures } from '@/components/booking-terms/CheckoutDisclosures';
import { WithBookingTerms } from '@/components/booking-terms/WithBookingTerms';
import { ExternalVenueNotice } from '@/components/details/ExternalVenueNotice';
import { CheckoutSavingsCard, OrderSummary } from '@/components/checkout';
import { BeforeYouPay } from '@/components/checkout/BeforeYouPay';
import { RentalBillRows } from '@/components/checkout/RentalCheckoutCard';
import { RentalRefundRules } from '@/components/checkout/RentalRefundRules';
import { RentalTermsConsent } from '@/components/checkout/RentalTermsConsent';
import { IssueNotice } from '@/components/issue-notice/IssueNotice';
import { FormPageScroll } from '@/components/Field';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { formatMoney } from '@/utils/checkout-math';
import { CheckoutForm } from '@/forms/checkout';

import type { CheckoutActions } from './checkoutActions';
import type { CheckoutState } from './useCheckoutState';

/** Renders nothing until there is an issue — module scope so its branch stays
 * off the form's own complexity budget (S3776). */
function CheckoutIssue({ issue }: Readonly<{ issue: ParsedIssue | null }>) {
  if (!issue) return null;
  return <IssueNotice issue={issue} page="Checkout" />;
}

interface CheckoutPayFormProps {
  s: CheckoutState;
  actions: CheckoutActions;
  breakup: NonNullable<CheckoutState['breakup']>;
}

/** The unpaid checkout: order summary, savings, any server issue and the form. */
export function CheckoutPayForm({ s, actions, breakup }: Readonly<CheckoutPayFormProps>) {
  const { t, checkout, coins } = s;
  const { pod, me } = checkout;
  return (
    <ScreenFooterProvider>
      <FormPageScroll>
        <OrderSummary
          pod={pod}
          breakup={s.payBreakup ?? breakup}
          grossTotal={breakup.total}
          discounts={s.discounts}
          seats={s.seats}
          unitAmount={Number(pod?.pod_amount) || 0}
          coins={s.coinSummary}
          roundOff={s.payBreakup ? coins.roundOff : 0}
          rentals={
            s.rentals.totals.count > 0
              ? { rows: <RentalBillRows rentals={s.rentals} />, total: s.rentals.totals.total }
              : null
          }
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
          coins={coins}
          originalTotal={breakup.total}
        />
        <CheckoutIssue issue={s.serverIssue.issue} />
        <WithBookingTerms podId={pod?.id}>
          {(terms) => (
            <CheckoutForm
              sheets
              pod
              initialValues={checkout.initialValues}
              mainAddress={me?.address ?? null}
              contact={s.contact}
              contactLoading={s.contactLoading}
              loading={s.submitting}
              errorMessage={s.error}
              dummyMode={s.dummyMode}
              gstCharged={breakup.gstPct > 0}
              // The number goes ON the button. On a multi-seat booking the summary
              // has usually scrolled away by the time the buyer reaches it, and the
              // last thing they read before paying should be what they will pay.
              payLabel={t('mweb.checkout.pay', {
                vars: {
                  amount: formatMoney(
                    breakup.currency,
                    coins.effectiveTotal + s.rentals.totals.total,
                  ),
                },
              })}
              payNote={terms ? t('bookingTerms.agree') : undefined}
              beforePay={
                <>
                  {pod?.host_venue ? <ExternalVenueNotice venue={pod.host_venue} compact /> : null}
                  <BeforeYouPay
                    terms={terms}
                    spotPrice={Number(pod?.pod_amount) || 0}
                    currency={breakup.currency}
                    hasMore={s.rentals.totals.count > 0}
                  >
                    <RentalRefundRules rentals={s.rentals} paidSpot={Number(pod?.pod_amount) > 0} />
                  </BeforeYouPay>
                  <RentalTermsConsent rentals={s.rentals} />
                  <CheckoutDisclosures gstCharged={breakup.gstPct > 0} />
                </>
              }
              onSubmit={actions.submit}
            />
          )}
        </WithBookingTerms>
      </FormPageScroll>
    </ScreenFooterProvider>
  );
}
