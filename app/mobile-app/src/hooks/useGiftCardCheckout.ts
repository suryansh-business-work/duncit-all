import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { MobilePublicFinanceDocument } from '@/graphql/checkout';
import {
  MobileCreateRazorpayGiftCardOrderDocument,
  MobileDummyGiftCardCheckoutDocument,
} from '@/graphql/gift-cards';
import { graphqlRequest } from '@/services/graphql.client';
import type { CheckoutFormValues } from '@/forms/checkout';
import {
  buildCheckoutBilling,
  buildCheckoutInitialValues,
  useRazorpayVerification,
  type CheckoutMe,
  type FinanceSettings,
  type RazorpayOrder,
} from '@/hooks/useCheckout';
import { downloadPaymentInvoice, maybeSaveMainAddress } from '@/hooks/checkoutRequests';
import type { GiftCardSelection } from '@/utils/gift-cards';
import type { ShipToValues } from '@duncit/forms/schemas';
import { GiftCardDeliveryMode as GqlDeliveryMode } from '@/generated/graphql/graphql';
import { useRefreshRegistration } from '@/components/PullToRefresh';
import { useMeStore } from '@/stores/me.store';

export type GiftCardPayment = ResultOf<
  typeof MobileDummyGiftCardCheckoutDocument
>['dummyGiftCardCheckout'];

/** Where the payment email's "back to checkout" link lands — the deep-link
 * grammar `useCheckout` established, on this flow's own route. */
const GIFT_CARD_CHECKOUT_URL = 'duncit-mobile://gift-cards/checkout';

/**
 * Loads the gift-card checkout context (finance + me) and runs the purchase
 * through the dedicated gift-card payment engine — charged at face value, no
 * coupons, no coins, no fees (stored value must not buy stored value). Verify
 * rides the shared Razorpay verification. RN twin of mWeb's gift-card
 * checkout data layer (rule 27); modeled on useProductCheckout.
 */
export function useGiftCardCheckout(selection: GiftCardSelection, total: number) {
  const [finance, setFinance] = useState<FinanceSettings | null>(null);
  // The buyer's contact and main address are the user info already in the
  // store — a checkout visit does not ask for the account again (mWeb twin).
  const me: CheckoutMe = useMeStore((s) => s.data?.me ?? null);
  const [isLoading, setIsLoading] = useState(true);
  const { verifyRazorpay, confirmingMessage } = useRazorpayVerification();

  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    graphqlRequest(MobilePublicFinanceDocument, undefined, { auth: true })
      .then((d) => active && setFinance(d.publicFinanceSettings))
      .catch(() => undefined)
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [attempt]);

  useRefreshRegistration(refetch);

  const initialValues = useMemo(() => buildCheckoutInitialValues(me), [me]);

  const buildInput = (values: CheckoutFormValues, shipTo: ShipToValues | null) => ({
    design_id: selection.design_id,
    quantity: selection.quantity,
    delivery_mode:
      selection.delivery_mode === 'PHYSICAL' ? GqlDeliveryMode.Physical : GqlDeliveryMode.Digital,
    shipping_address: shipTo,
    amount: selection.amount,
    // The amount on the Pay button: the server refuses to charge anything else.
    expected_total: total,
    recipient_email: selection.recipient_email || null,
    recipient_name: selection.recipient_name || null,
    message: selection.message || null,
    contact_name: values.full_name.trim(),
    contact_email: values.email,
    contact_phone_extension: values.phone_extension,
    contact_phone_number: values.phone_number,
    billing: buildCheckoutBilling(values, me?.address ?? null),
    checkout_url: GIFT_CARD_CHECKOUT_URL,
  });

  /** `shipTo` is the delivery address of a printed order; null for email delivery. */
  const pay = async (
    values: CheckoutFormValues,
    shipTo: ShipToValues | null = null,
  ): Promise<GiftCardPayment> => {
    await maybeSaveMainAddress(values, me);
    const data = await graphqlRequest(
      MobileDummyGiftCardCheckoutDocument,
      { input: { ...buildInput(values, shipTo), simulate_failure: values.simulate_failure } },
      { auth: true },
    );
    return data.dummyGiftCardCheckout;
  };

  const createRazorpayGiftCardOrder = async (
    values: CheckoutFormValues,
    shipTo: ShipToValues | null = null,
  ): Promise<RazorpayOrder> => {
    await maybeSaveMainAddress(values, me);
    const data = await graphqlRequest(
      MobileCreateRazorpayGiftCardOrderDocument,
      { input: buildInput(values, shipTo) },
      { auth: true },
    );
    return data.createRazorpayGiftCardOrder;
  };

  return {
    finance,
    me,
    initialValues,
    isLoading,
    pay,
    createRazorpayGiftCardOrder,
    verifyRazorpay,
    confirmingMessage,
    downloadInvoice: downloadPaymentInvoice,
  };
}
