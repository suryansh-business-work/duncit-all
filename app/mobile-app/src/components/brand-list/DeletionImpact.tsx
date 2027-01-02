import { Text, XStack, YStack } from 'tamagui';
import { formatMoney } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { FoldSection } from '@/components/brand-returns/FoldSection';
import { CatalogDeletionKind } from '@/generated/graphql/graphql';
import type { DeletionPreview } from '@/hooks/useCatalogDeletionRequest';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * The warning before a live brand or product is deleted: what is still running
 * on it, a brand's products, and how the request plays out. RN twin of the Partner app's
 * DeletionImpact.
 */
export function DeletionImpact({ preview }: Readonly<{ preview: DeletionPreview }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { open_orders: openOrders, open_returns: openReturns, orders, products } = preview.impact;
  const running = openOrders > 0 || openReturns > 0;
  const isBrand = preview.kind === CatalogDeletionKind.Brand;

  return (
    <YStack gap={12}>
      <YStack
        role="status"
        gap={4}
        padding={12}
        borderRadius="$3"
        backgroundColor={running ? '$dangerSoft' : '$soft'}
        testID="deletion-impact"
      >
        <Text fontSize={14} fontWeight="700" color={running ? '$danger' : '$color'}>
          {t(
            running
              ? 'partners.deletionRequest.warningTitle'
              : 'partners.deletionRequest.noRunningTitle',
          )}
        </Text>
        <Text fontSize={13} color="$color">
          {running
            ? t('partners.deletionRequest.warningCounts', {
                vars: { orders: openOrders, returns: openReturns },
              })
            : t('partners.deletionRequest.noRunningBody')}
        </Text>
      </YStack>
      <Text fontSize={13} color="$color">
        {t('partners.deletionRequest.howItWorks')}
      </Text>
      {isBrand ? (
        <Text fontSize={13} color="$color">
          {t('partners.deletionRequest.brandWaitsForProducts')}
        </Text>
      ) : null}
      {orders.length > 0 ? (
        <FoldSection
          title={t('partners.deletionRequest.ordersHeadingCount', { vars: { count: openOrders } })}
          summary={t('partners.deletionRequest.ordersTapHint')}
          icon="receipt-long"
          testID="deletion-orders-fold"
        >
          <YStack gap={8} testID="deletion-orders">
            <Text fontSize={12} color="$muted">
              {t('partners.deletionRequest.ordersRefundHint')}
            </Text>
            {orders.map((order) => (
              <XStack key={order.id} gap={8} alignItems="center" justifyContent="space-between">
                <YStack flex={1} minWidth={0}>
                  <Text fontSize={13} fontWeight="600" color="$color">
                    {order.order_no}
                  </Text>
                  <Text fontSize={12} color="$muted">
                    {t('partners.deletionRequest.orderLine', {
                      vars: {
                        date: formatDate(order.created_at),
                        units: order.units,
                        buyer: order.buyer_name,
                        amount: formatMoney(order.total, {
                          decimals: 2,
                          symbol: order.currency_symbol || undefined,
                        }),
                      },
                    })}
                  </Text>
                </YStack>
                <ToneChip
                  label={order.fulfilment_status}
                  tone="neutral"
                  testID={`deletion-order-${order.id}`}
                />
              </XStack>
            ))}
            {openOrders > orders.length ? (
              <Text fontSize={12} color="$muted">
                {t('partners.deletionRequest.ordersMore', {
                  vars: { shown: orders.length, total: openOrders },
                })}
              </Text>
            ) : null}
          </YStack>
        </FoldSection>
      ) : null}
      {isBrand && products.length > 0 ? (
        <FoldSection
          title={t('partners.deletionRequest.productsHeading', {
            vars: { count: products.length },
          })}
          summary={t('partners.deletionRequest.productsTapHint')}
          icon="inventory-2"
          testID="deletion-products-fold"
        >
          <YStack gap={8} testID="deletion-products">
            {products.map((product) => (
              <XStack key={product.id} gap={8} alignItems="center" justifyContent="space-between">
                <Text flex={1} fontSize={13} color="$color">
                  {product.product_name}
                </Text>
                {product.is_active ? null : (
                  <ToneChip
                    label={t('partners.ecommBrandPage.paused')}
                    tone="pending"
                    testID={`deletion-product-paused-${product.id}`}
                  />
                )}
              </XStack>
            ))}
          </YStack>
        </FoldSection>
      ) : null}
    </YStack>
  );
}
