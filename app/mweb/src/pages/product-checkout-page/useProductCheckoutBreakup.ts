import { useEffect, useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { buildBreakup } from '../checkout-page/checkoutMath';
import type { ProductCartItemInput } from '../checkout-page/queries';
import type { CheckoutSession } from '../checkout-page/useCheckoutSession';
import type { useProductShippingQuote } from './useProductShippingQuote';

export const PRODUCT_CHECKOUT_GST = gql`
  query ProductCheckoutGst($input: ProductCheckoutGstInput!) {
    productCheckoutGst(input: $input) {
      gst_pct
      gst_amount
    }
  }
`;

interface Args {
  amount: number;
  items: ProductCartItemInput[];
  session: Pick<CheckoutSession, 'finance' | 'coupon'>;
  /** The delivery quote: there is nothing to ask about until its charge is known. */
  delivery: Pick<ReturnType<typeof useProductShippingQuote>, 'status' | 'quote'>;
}

/**
 * The order's bill. Once Finance has a shop or delivery rate switched on, its
 * GST row is the server's, so it reads as the invoice will; otherwise (also
 * when it cannot be asked) the page's own figure at the general rate stands.
 * Display only — the server prices the charge itself.
 * Native twin: hooks/useCheckoutGst.
 */
export function useProductCheckoutBreakup({ amount, items, session, delivery }: Args) {
  const { finance, coupon } = session;
  const deliveryCharge = delivery.status === 'READY' && delivery.quote ? delivery.quote.total : null;
  const { data, error } = useQuery<{ productCheckoutGst?: { gst_pct: number; gst_amount: number } | null }>(
    PRODUCT_CHECKOUT_GST,
    {
      variables: {
        input: { items, delivery_charge: deliveryCharge ?? 0, coupon_code: coupon?.ok ? coupon.code : null },
      },
      skip: deliveryCharge === null || items.length === 0,
      fetchPolicy: 'no-cache',
    },
  );
  useEffect(() => {
    if (error) logs.mWeb.warn('product-checkout', 'useProductCheckoutBreakup', { error });
  }, [error]);
  const gst = data?.productCheckoutGst;
  return useMemo(() => {
    const base = buildBreakup(amount, finance);
    return base && gst ? { ...base, gst: gst.gst_amount, gstPct: gst.gst_pct } : base;
  }, [amount, finance, gst]);
}
