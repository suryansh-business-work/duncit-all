import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import type { RazorpayErrorLike } from '@duncit/utils';
import type { ShipToValues } from '@duncit/forms/schemas';
import {
  CHECKOUT_ME,
  PUBLIC_FINANCE,
  VERIFY_RAZORPAY_PAYMENT,
  type CheckoutForm,
  type CheckoutPaymentRow,
} from '../checkout-page/queries';
import {
  loadRazorpay,
  openRazorpayCheckout,
  type RazorpayOrderData,
  type RazorpaySignature,
} from '../checkout-page/razorpayCheckout';
import { toCheckoutBilling } from '../checkout-page/checkout';
import { useCheckoutBillingForm } from '../checkout-page/useCheckoutBillingForm';
import { parseApiError } from '../../utils/parseApiError';
import { useTranslation } from '../../i18n/useTranslation';
import type { GiftCardSelection } from '../gift-cards-page/queries';
import { CREATE_RAZORPAY_GIFT_CARD_ORDER, DUMMY_GIFT_CARD_CHECKOUT } from './queries';

interface Args {
  /** The amount on the Pay button: the server refuses to charge anything else. */
  total: number;
  /** Told what Razorpay said, so the page can explain it and open a ticket. */
  onPaymentFailure: (error: RazorpayErrorLike | null) => void;
}

/**
 * The pay handler for the gift card checkout. Razorpay is the live gateway
 * when configured (create order → hosted sheet → shared verify); the dummy
 * gateway is the local fallback. Charged at face value — no coupons, coins or
 * fees, which is why this never touches the checkout session's extras.
 */
export function useGiftCardPayment({ total, onPaymentFailure }: Readonly<Args>) {
  const { t } = useTranslation();
  const { data: financeData, loading: financeLoading } = useQuery<any>(PUBLIC_FINANCE);
  // USER_INFO already holds these fields, so this answers from the cache.
  const { data: meData, loading: meLoading } = useQuery<any>(CHECKOUT_ME, { fetchPolicy: 'cache-first' });
  const [doDummy] = useMutation<any>(DUMMY_GIFT_CARD_CHECKOUT);
  const [doOrder] = useMutation<any>(CREATE_RAZORPAY_GIFT_CARD_ORDER);
  const [doVerify] = useMutation<any>(VERIFY_RAZORPAY_PAYMENT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<CheckoutPaymentRow | null>(null);

  const finance = financeData?.publicFinanceSettings;
  const me = meData?.me;
  // Every payment is invoiced, so the server refuses one without a billing
  // address — the same billing form the pod checkout uses, prefilled from the profile.
  const billingForm = useCheckoutBillingForm(me);

  // Fetch the Razorpay script while the buyer fills the form, as the pod
  // checkout does, so Pay opens the sheet without a script download first.
  const razorpayLive = !!finance?.razorpay_enabled;
  useEffect(() => {
    if (razorpayLive) loadRazorpay().catch(() => undefined);
  }, [razorpayLive]);

  const verifyRazorpay = async (paymentDocId: string, sig: RazorpaySignature) => {
    setSubmitting(true);
    try {
      const res = await doVerify({ variables: { input: { payment_doc_id: paymentDocId, ...sig } } });
      const payment = res.data?.verifyRazorpayPayment;
      if (payment?.status === 'SUCCESS') setSuccess(payment);
      else setError(t('mweb.checkout.errorNotVerified'));
    } catch (verifyError) {
      setError(parseApiError(verifyError));
    } finally {
      setSubmitting(false);
    }
  };

  /** `shipTo` is the delivery address of a printed order; null for email delivery. */
  const pay = async (selection: GiftCardSelection, values: CheckoutForm, shipTo: ShipToValues | null) => {
    setError(null);
    setSubmitting(true);
    const input = {
      design_id: selection.design_id,
      quantity: selection.quantity,
      delivery_mode: selection.delivery_mode,
      shipping_address: shipTo,
      amount: selection.amount,
      expected_total: total,
      recipient_email: selection.recipient_email || null,
      recipient_name: selection.recipient_name || null,
      message: selection.message || null,
      contact_name: [me?.first_name, me?.last_name].filter(Boolean).join(' ').trim(),
      // The profile's address, or the one typed when the account has none.
      contact_email: values.email.trim().toLowerCase(),
      contact_phone_extension: me?.phone_extension ?? '',
      contact_phone_number: me?.phone_number ?? '',
      billing: toCheckoutBilling(values, billingForm.mainAddress),
      checkout_url: globalThis.window.location.href,
    };
    try {
      await billingForm.persistMainAddress(values);
      if (finance?.razorpay_enabled) {
        const orderRes = await doOrder({ variables: { input } });
        const order = orderRes.data?.createRazorpayGiftCardOrder;
        if (!order) {
          setError(t('mweb.checkout.errorStart'));
          return;
        }
        setSubmitting(false);
        await openRazorpayCheckout(order as RazorpayOrderData, {
          onSuccess: (sig: RazorpaySignature) => verifyRazorpay(order.payment_doc_id, sig),
          onFailure: onPaymentFailure,
        });
        return;
      }
      if (finance?.dummy_mode) {
        const res = await doDummy({ variables: { input: { ...input, simulate_failure: false } } });
        const payment = res.data?.dummyGiftCardCheckout;
        if (payment?.status === 'SUCCESS') setSuccess(payment);
        else setError(t('mweb.checkout.errorFailed'));
        return;
      }
      setError(t('mweb.checkout.errorNotConfigured'));
    } catch (submitError) {
      setError(parseApiError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return { finance, financeLoading, me, meLoading, billingForm, submitting, error, setError, success, pay };
}
