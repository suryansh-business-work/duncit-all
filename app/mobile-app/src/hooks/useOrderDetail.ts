import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import {
  MyProductOrderDocument,
  MyProductOrderSellerInvoiceDocument,
} from '@/graphql/order-detail';
import { MyPodShopReturnsDocument } from '@/graphql/pod-shop-returns';
import {
  fetchPaymentInvoice,
  shareOrderDocument,
  type OrderDocumentFile,
  type OrderNotice,
} from '@/hooks/order-document';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import type { PodShopReturn } from '@/utils/product-orders';

/** One of the buyer's own pod-shop orders, as the detail screen reads it. */
export type OrderDetail = NonNullable<ResultOf<typeof MyProductOrderDocument>['myProductOrder']>;

/** Which document is being fetched right now. */
export type OrderDownloadKind = 'invoice' | 'sellerInvoice';

export type { OrderNotice } from '@/hooks/order-document';

/**
 * One order of the buyer's, its returns, and the two documents it offers.
 * Both queries reload on pull-to-refresh (via useReloadableQuery) and together
 * through `reload`, because a return changes what is still returnable. A
 * document is handed to the OS share sheet, which is how this app saves a file.
 * RN twin of mWeb's order-detail-page (index + useOrderDownloads).
 */
export function useOrderDetail(orderId: string) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [returns, setReturns] = useState<PodShopReturn[]>([]);
  const [error, setError] = useState('');
  const [returnsError, setReturnsError] = useState('');
  const [notice, setNotice] = useState<OrderNotice | null>(null);
  const [downloading, setDownloading] = useState<OrderDownloadKind | null>(null);

  const loadOrder = useCallback(async () => {
    const data = await graphqlRequest(MyProductOrderDocument, { id: orderId }, { auth: true });
    setOrder(data.myProductOrder ?? null);
    setError('');
  }, [orderId]);
  const loadReturns = useCallback(async () => {
    const data = await graphqlRequest(MyPodShopReturnsDocument, undefined, { auth: true });
    setReturns(data.myPodShopReturns.filter((ret) => ret.order_id === orderId));
    setReturnsError('');
  }, [orderId]);

  const orderQuery = useReloadableQuery(loadOrder, {
    onError: (e) => setError(toErrorMessage(e, t('mweb.orderDetail.loadFailed'))),
  });
  const returnsQuery = useReloadableQuery(loadReturns, {
    onError: () => setReturnsError(t('mweb.podShopReturns.loadFailed')),
  });
  const { refetch: refetchOrder } = orderQuery;
  const { refetch: refetchReturns } = returnsQuery;
  const reload = useCallback(
    () => Promise.all([refetchOrder(), refetchReturns()]),
    [refetchOrder, refetchReturns],
  );

  /** Fetches one document and shares it, saying what went wrong. */
  const download = async (kind: OrderDownloadKind, fetchFile: () => Promise<OrderDocumentFile>) => {
    setDownloading(kind);
    setNotice(null);
    setNotice(await shareOrderDocument(fetchFile, t));
    setDownloading(null);
  };

  return {
    order,
    returns,
    isLoading: orderQuery.isLoading,
    error,
    returnsError,
    notice,
    setNotice,
    downloading,
    reload,
    /** Duncit's invoice for the payment behind the order — the payer's own. */
    downloadInvoice: (target: Pick<OrderDetail, 'order_no' | 'payment_id'>) =>
      download('invoice', () => fetchPaymentInvoice(target.payment_id, target.order_no)),
    /** The seller's tax invoice for the shipment — refused, in words, until it is booked. */
    downloadSellerInvoice: (target: Pick<OrderDetail, 'id'>) =>
      download('sellerInvoice', async () => {
        const data = await graphqlRequest(
          MyProductOrderSellerInvoiceDocument,
          { id: target.id },
          { auth: true },
        );
        const file = data.myProductOrderSellerInvoice;
        return {
          base64: file.content_base64,
          fileName: `seller-${file.filename}`,
          mime: file.mime,
        };
      }),
  };
}
