import { useEffect } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';

export const POD_CHECKOUT_GST = gql`
  query PodCheckoutGstRate($input: CheckoutQuoteInput!) {
    checkoutQuote(input: $input) {
      gst_pct
    }
  }
`;

/**
 * The GST rate the server bills this pod's booking at — the event category's own
 * rate where Finance set one — so the row reads as the invoice will. Undefined
 * until answered, or when it cannot be asked: the general rate then stands.
 * Native twin: hooks/useCheckoutGst.
 */
export function usePodGstPct(podId: string | undefined, amount: number): number | undefined {
  const { data, error } = useQuery<{ checkoutQuote?: { gst_pct: number } }>(POD_CHECKOUT_GST, {
    variables: { input: { pod_id: podId, amount } },
    skip: !podId || amount <= 0,
    fetchPolicy: 'no-cache',
  });
  useEffect(() => {
    if (error) logs.mWeb.warn('checkout', 'usePodGstPct', { error });
  }, [error]);
  return data?.checkoutQuote?.gst_pct;
}
