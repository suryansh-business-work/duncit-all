import { useMutation } from '@apollo/client/react';
import {
  CREATE_RAZORPAY_PRODUCT_ORDER,
  DUMMY_PRODUCT_CHECKOUT,
  type CheckoutForm,
  type ProductCartItemInput,
} from '../checkout-page/queries';
import {
  openRazorpayCheckout,
  type RazorpayOrderData,
  type RazorpaySignature,
} from '../checkout-page/razorpayCheckout';
import { parseApiError } from '../../utils/parseApiError';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutSession } from '../checkout-page/useCheckoutSession';
import type { CoinRedemption } from '../checkout-page/useCoinRedemption';
import type { RazorpayErrorLike } from '@duncit/utils';

import { buildProductCheckoutInput } from './productCheckoutInput';

interface Args {
  session: CheckoutSession;
  items: ProductCartItemInput[];
  coins: CoinRedemption;
  /** Told what Razorpay said, so the page can explain it and open a ticket. */
  onPaymentFailure: (error: RazorpayErrorLike | null) => void;
}

/**
 * The pay handler for the standalone product checkout. Razorpay is the live
 * gateway when configured (create order → hosted sheet → shared verify); the
 * dummy gateway is the local fallback. Never touches the pod-join engine.
 */
export function useProductPayment({ session, items, coins, onPaymentFailure }: Args) {
  const { t } = useTranslation();
  const [doDummy] = useMutation<any>(DUMMY_PRODUCT_CHECKOUT);
  const [doRazorpay] = useMutation<any>(CREATE_RAZORPAY_PRODUCT_ORDER);

  return async (values: CheckoutForm) => {
    session.setError(null);
    session.setSubmitting(true);
    const finance = session.finance;
    const { input, simulate_failure } = buildProductCheckoutInput(values, {
      items,
      mainAddress: session.me?.address ?? null,
      couponCode: session.coupon?.ok ? session.coupon.code : null,
      redeemCoins: coins.applied,
      expectedTotal: coins.effectiveTotal,
      pickedContact: session.pickedContact,
    });
    await session.persistMainAddress(values);
    try {
      if (finance?.razorpay_enabled) {
        const orderRes = await doRazorpay({ variables: { input } });
        const order = orderRes.data?.createRazorpayProductOrder;
        if (!order) {
          session.setError(t('mweb.checkout.errorStart'));
          return;
        }
        if (order.free && order.payment) {
          session.finishSuccess(order.payment);
          return;
        }
        session.setSubmitting(false);
        await openRazorpayCheckout(order as RazorpayOrderData, {
          onSuccess: (sig: RazorpaySignature) => session.verifyRazorpay(order.payment_doc_id, sig),
          // Every failure used to be reported as the buyer's own cancellation.
          onFailure: onPaymentFailure,
        });
        return;
      }
      if (finance?.dummy_mode) {
        const res = await doDummy({ variables: { input: { ...input, simulate_failure } } });
        const payment = res.data?.dummyProductCheckout;
        if (payment?.status === 'SUCCESS') session.finishSuccess(payment);
        else session.setError(t('mweb.checkout.errorFailed'));
        return;
      }
      session.setError(t('mweb.checkout.errorNotConfigured'));
    } catch (submitError: any) {
      session.setError(parseApiError(submitError));
    } finally {
      session.setSubmitting(false);
    }
  };
}
