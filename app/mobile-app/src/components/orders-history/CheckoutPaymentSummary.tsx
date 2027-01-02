import { Spinner, Text, XStack, YStack } from 'tamagui';
import {
  checkoutPaymentFacts,
  checkoutPaymentNotes,
  checkoutRefunds,
  formatMoney,
  refundCopy,
  type OrderRefundView,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useLoadingRegion } from '@/components/Skeleton';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutPayment, PodShopReturn } from '@/utils/product-orders';
import { CheckoutInvoiceButton } from './CheckoutInvoiceButton';

interface Props {
  /** The checkout's shipments whose refunds to list. */
  orders: ReadonlyArray<{ id: string; order_no: string; refund: OrderRefundView }>;
  returns: readonly PodShopReturn[];
  payment: CheckoutPayment | null | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  /** Offer the payment's invoice here — off where the screen already does. */
  withInvoice?: boolean;
}

/**
 * The money behind one checkout: what was paid, how, under which reference, the
 * refunds recorded against it and its invoice. mWeb twin:
 * pages/orders-history-page/CheckoutPaymentSummary (rule 27).
 */
export function CheckoutPaymentSummary({
  orders,
  returns,
  payment,
  loading,
  failed,
  onRetry,
  withInvoice,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useDateFormat();
  const loadingRegion = useLoadingRegion();
  const money = (amount: number) => formatMoney(amount, { symbol: payment?.currency_symbol });
  const refunds = checkoutRefunds<OrderRefundView>(orders, returns);
  const firstOrder = orders[0];

  return (
    <YStack gap={6} testID="checkout-payment">
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {t('mweb.podShopOrders.checkoutTitle')}
      </Text>
      {failed && !payment ? (
        <YStack gap={6} alignItems="flex-start" testID="checkout-payment-error">
          <Text role="alert" fontSize={13} color="$danger">
            {t('mweb.podShopOrders.paymentLoadFailed')}
          </Text>
          <DuncitButton
            label={t('mweb.ordersHistory.retry')}
            variant="outline"
            size="sm"
            testID="checkout-payment-retry"
            onPress={onRetry}
          />
        </YStack>
      ) : null}
      {loading && !payment ? (
        <XStack gap={8} alignItems="center" testID="checkout-payment-loading">
          <Spinner {...loadingRegion} size="small" />
          <Text role="status" fontSize={13} color="$muted">
            {t('mweb.podShopOrders.paymentLoading')}
          </Text>
        </XStack>
      ) : null}
      {payment ? (
        <>
          {checkoutPaymentFacts(payment, money, formatDateTime).map((fact) => (
            <XStack key={fact.id} justifyContent="space-between" gap={8}>
              <Text fontSize={13} color="$muted">
                {t(fact.labelKey)}
              </Text>
              <Text
                testID={`checkout-${fact.id}`}
                fontSize={13}
                fontWeight="600"
                color="$color"
                flexShrink={1}
                textAlign="right"
              >
                {fact.valueKey ? t(fact.valueKey) : fact.value}
              </Text>
            </XStack>
          ))}
          {checkoutPaymentNotes(payment).map((key) => (
            <Text key={key} fontSize={12} color="$muted">
              {t(key)}
            </Text>
          ))}
        </>
      ) : null}
      {refunds.length > 0 ? (
        <YStack gap={2} testID="checkout-refunds">
          <Text role="heading" fontSize={13} fontWeight="700" color="$color">
            {t('mweb.podShopOrders.refunds')}
          </Text>
          {refunds.map((entry) =>
            refundCopy(entry.refund, money, formatDate).map((line) => (
              <Text key={`${entry.id}-${line.key}`} fontSize={12} color="$color">
                {`${t(entry.label.key, { vars: entry.label.vars })}: ${t(line.key, { vars: line.vars })}`}
              </Text>
            )),
          )}
        </YStack>
      ) : null}
      {withInvoice && payment?.invoice_no && firstOrder ? (
        <CheckoutInvoiceButton paymentId={payment.id} orderNo={firstOrder.order_no} />
      ) : null}
    </YStack>
  );
}
