import { useCallback, useState } from 'react';

import { MyCheckoutPaymentDocument, MyCheckoutShipmentsDocument } from '@/graphql/checkout-orders';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';
import type { CheckoutPayment, CheckoutShipment } from '@/utils/product-orders';

/**
 * The checkout behind one order's screen: its payment and the buyer's orders to
 * find the other shipments in. RN twin of the two useQuery calls in mWeb's
 * OrderCheckoutSection.
 */
export function useOrderCheckout(paymentId: string) {
  const [payment, setPayment] = useState<CheckoutPayment | null>(null);
  const [shipments, setShipments] = useState<CheckoutShipment[]>([]);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [shipmentsFailed, setShipmentsFailed] = useState(false);

  const loadPayment = useCallback(async () => {
    const data = await graphqlRequest(MyCheckoutPaymentDocument, { id: paymentId }, { auth: true });
    setPayment(data.myPayment ?? null);
    setPaymentFailed(false);
  }, [paymentId]);
  const loadShipments = useCallback(async () => {
    const data = await graphqlRequest(MyCheckoutShipmentsDocument, undefined, { auth: true });
    setShipments(data.myProductOrders);
    setShipmentsFailed(false);
  }, []);

  const paymentQuery = useReloadableQuery(loadPayment, { onError: () => setPaymentFailed(true) });
  const shipmentsQuery = useReloadableQuery(loadShipments, {
    onError: () => setShipmentsFailed(true),
  });
  const { refetch: refetchPayment } = paymentQuery;
  const { refetch: refetchShipments } = shipmentsQuery;
  const reload = useCallback(
    () => Promise.all([refetchPayment(), refetchShipments()]),
    [refetchPayment, refetchShipments],
  );

  return {
    payment,
    shipments,
    paymentLoading: paymentQuery.isLoading,
    paymentFailed,
    shipmentsFailed,
    reload,
  };
}
