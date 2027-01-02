import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { MobilePodCheckoutGstDocument } from '@/graphql/checkout';
import { MobileProductCheckoutGstDocument } from '@/graphql/productCheckout';
import type { ProductCartItemInput, ProductCheckoutGstInput } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * The GST rate the server bills this pod's booking at — the event category's own
 * rate where Finance set one — so the row reads as the invoice will. Undefined
 * until answered, or when it cannot be asked: the general rate then stands.
 * mWeb twin: checkout-page/usePodGstPct.
 */
export function usePodGstPct(podId: string | undefined, amount: number): number | undefined {
  const [answer, setAnswer] = useState<{ podId: string; pct: number } | null>(null);

  useEffect(() => {
    if (!podId || amount <= 0) return undefined;
    let active = true;
    graphqlRequest(
      MobilePodCheckoutGstDocument,
      { input: { pod_id: podId, amount } },
      { auth: true },
    )
      .then((data) => active && setAnswer({ podId, pct: data.checkoutQuote.gst_pct }))
      .catch((error: unknown) => logs.mobileApp.warn('checkout', 'usePodGstPct', { error }));
    return () => {
      active = false;
    };
  }, [podId, amount]);

  return answer && answer.podId === podId ? answer.pct : undefined;
}

interface ProductCheckoutGst {
  gst_pct: number;
  gst_amount: number;
}

/**
 * The GST this order's invoice will show, once Finance has a shop or delivery
 * rate switched on. Null otherwise, before the delivery charge is known, and
 * when it cannot be asked: the screen's own figure at the general rate then
 * stands. Display only — the server prices the charge itself.
 * mWeb twin: product-checkout-page/useProductCheckoutGst.
 */
export function useProductCheckoutGst(
  items: ProductCartItemInput[],
  deliveryCharge: number | null,
  couponCode: string | null,
): ProductCheckoutGst | null {
  // The question itself is the key: an answer to an older cart is never shown.
  const question =
    deliveryCharge === null || items.length === 0
      ? null
      : JSON.stringify({ items, delivery_charge: deliveryCharge, coupon_code: couponCode });
  const [answer, setAnswer] = useState<{ question: string; gst: ProductCheckoutGst | null } | null>(
    null,
  );

  useEffect(() => {
    if (question === null) return undefined;
    let active = true;
    const input = JSON.parse(question) as ProductCheckoutGstInput;
    graphqlRequest(MobileProductCheckoutGstDocument, { input }, { auth: true })
      .then((data) => active && setAnswer({ question, gst: data.productCheckoutGst ?? null }))
      .catch((error: unknown) =>
        logs.mobileApp.warn('product-checkout', 'useProductCheckoutGst', { error }),
      );
    return () => {
      active = false;
    };
  }, [question]);

  return answer && answer.question === question ? answer.gst : null;
}
