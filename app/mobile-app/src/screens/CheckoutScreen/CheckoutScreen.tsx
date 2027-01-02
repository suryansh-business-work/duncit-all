import type { ReactNode } from 'react';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PageRise } from '@/animations/PageRise';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import {
  CheckoutSuccess,
  AlreadyBookedDialog,
  ProcessingOverlay,
  RazorpayWebView,
} from '@/components/checkout';
import { PaymentFailureDialog } from '@/components/payment-failure';
import { StackScreen } from '@/components/StackScreen';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { TipsLoader } from '@/components/TipsLoader';

import { checkoutActions } from './checkoutActions';
import { CheckoutPayForm } from './CheckoutPayForm';
import { useCheckoutState } from './useCheckoutState';

/** Checkout — order summary + contact/payment form. Uses the dummy gateway when
 * finance dummy_mode is on, else live Razorpay. RN twin of mWeb's CheckoutPage. */
export function CheckoutScreen() {
  const s = useCheckoutState();
  const { t, navigation, checkout, payment, breakup, order, setOrder, paymentFailure } = s;
  const { finance, pod, isLoading, downloadInvoice, confirmingMessage } = checkout;
  const actions = checkoutActions(s);

  let checkoutBody: ReactNode;
  if (isLoading && !finance) {
    checkoutBody = <TipsLoader testID="checkout-loading" />;
  } else if (breakup) {
    checkoutBody = payment ? (
      <ScreenFooterProvider>
        <PageRise>
          <RefreshScrollView
            contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen }}
          >
            <CheckoutSuccess
              payment={payment}
              pod={pod}
              onDownloadInvoice={() => downloadInvoice(payment.id, payment.invoice_no ?? 'invoice')}
              onDownloadTicket={s.onDownloadTicket}
              onHome={() => navigation.navigate('Home')}
              onProfile={() => navigation.navigate('PodHistory')}
              rentalDepositRefundable={s.rentals.settings?.deposit_refundable !== false}
            />
          </RefreshScrollView>
        </PageRise>
      </ScreenFooterProvider>
    ) : (
      <CheckoutPayForm s={s} actions={actions} breakup={breakup} />
    );
  } else {
    checkoutBody = (
      <Text
        testID="checkout-unavailable"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$muted"
      >
        {t('mweb.checkout.unavailable')}
      </Text>
    );
  }

  return (
    <StackScreen title={t('mweb.checkout.title')} testID="checkout-screen">
      {checkoutBody}
      <RazorpayWebView
        order={order}
        open={!!order}
        onSuccess={actions.finishVerify}
        onFailure={(error) => {
          // Close the sheet, then say what actually happened — every failure
          // used to be reported as the buyer's own cancellation.
          setOrder(null);
          paymentFailure.report(error).catch(() => undefined);
        }}
      />
      <PaymentFailureDialog
        failure={paymentFailure.failure}
        ticketNo={paymentFailure.ticketNo}
        ticketPending={paymentFailure.ticketPending}
        ticketFailed={paymentFailure.ticketFailed}
        // Pod bookings only: a Duncit payment to file a deduction claim against.
        claim={paymentFailure.paymentDocId ? { paymentDocId: paymentFailure.paymentDocId } : null}
        onClose={paymentFailure.dismiss}
        onRetry={() => {
          paymentFailure.dismiss();
          s.setError('');
        }}
      />
      <AlreadyBookedDialog
        open={s.alreadyBookedOpen}
        onClose={() => s.setAlreadyBookedOpen(false)}
        onHistory={() => {
          s.setAlreadyBookedOpen(false);
          navigation.navigate('PodHistory');
        }}
      />
      <ProcessingOverlay open={s.submitting} message={confirmingMessage} />
    </StackScreen>
  );
}
