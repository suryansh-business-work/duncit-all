import { useCallback, useState } from 'react';

import { MyCheckoutPaymentsDocument } from '@/graphql/checkout-orders';
import { MyPodShopReturnsDocument } from '@/graphql/pod-shop-returns';
import { MyProductOrdersDocument } from '@/graphql/product-orders';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import type { CheckoutPayment, HistoryOrder, PodShopReturn } from '@/utils/product-orders';

/**
 * My Orders' data: every order the buyer placed, every pod-shop return they
 * asked for and the payments behind them. All reload on pull-to-refresh (via
 * useReloadableQuery) and together through `reload`, because a return changes
 * what is still returnable and refunded. RN twin of the useQuery calls in
 * mWeb's OrdersHistoryPage.
 */
export function useOrdersHistory() {
  const { t } = useTranslation();
  const [orders, setOrders] = useState<HistoryOrder[]>([]);
  const [returns, setReturns] = useState<PodShopReturn[]>([]);
  const [error, setError] = useState('');
  const [returnsError, setReturnsError] = useState('');
  const [payments, setPayments] = useState<CheckoutPayment[]>([]);
  const [paymentsFailed, setPaymentsFailed] = useState(false);

  const loadOrders = useCallback(async () => {
    const data = await graphqlRequest(MyProductOrdersDocument, undefined, { auth: true });
    setOrders(data.myProductOrders);
    setError('');
  }, []);
  const loadReturns = useCallback(async () => {
    const data = await graphqlRequest(MyPodShopReturnsDocument, undefined, { auth: true });
    setReturns(data.myPodShopReturns);
    setReturnsError('');
  }, []);

  const loadPayments = useCallback(async () => {
    const data = await graphqlRequest(MyCheckoutPaymentsDocument, undefined, { auth: true });
    setPayments(data.myPayments);
    setPaymentsFailed(false);
  }, []);

  const ordersQuery = useReloadableQuery(loadOrders, {
    onError: (e) => setError(toErrorMessage(e, t('mweb.ordersHistory.loadFailed'))),
  });
  const returnsQuery = useReloadableQuery(loadReturns, {
    onError: () => setReturnsError(t('mweb.podShopReturns.loadFailed')),
  });

  const paymentsQuery = useReloadableQuery(loadPayments, {
    onError: () => setPaymentsFailed(true),
  });

  const { refetch: refetchOrders } = ordersQuery;
  const { refetch: refetchReturns } = returnsQuery;
  const { refetch: refetchPayments } = paymentsQuery;
  const reload = useCallback(
    () => Promise.all([refetchOrders(), refetchReturns(), refetchPayments()]),
    [refetchOrders, refetchReturns, refetchPayments],
  );

  return {
    orders,
    returns,
    payments,
    paymentsLoading: paymentsQuery.isLoading,
    paymentsFailed,
    isLoading: ordersQuery.isLoading,
    error,
    returnsError,
    reload,
  };
}
