import { MaterialIcons } from '@expo/vector-icons';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { brandOrderActions, buildOrderTimeline } from '@duncit/utils';

import { BrandOrderActions } from '@/components/brand-orders/BrandOrderActions';
import { BrandOrderItems } from '@/components/brand-orders/BrandOrderItems';
import { OrderStatusChip } from '@/components/brand-orders/BrandOrderRow';
import { BrandOrderShipment } from '@/components/brand-orders/BrandOrderShipment';
import { DuncitButton } from '@/components/DuncitButton';
import { OrderTrackingTimeline } from '@/components/pod-history/OrderTrackingTimeline';
import { PinnedScroll } from '@/components/PinnedScroll';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { useBrandOrder } from '@/hooks/useBrandOrder';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Brand Orders → one order (/products/orders/:id): its progress, lines,
 * ship-to and shipment, and the actions it allows right now. What the last
 * action did is said at the top. mWeb twin: pages/brand-order-detail-page.
 */
export function BrandOrderDetailScreen() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { id } = useRoute<RouteProp<RootStackParamList, 'BrandOrderDetail'>>().params;
  const desk = useBrandOrder(id);
  const { onPrimary } = useThemeColors();
  const order = desk.order;

  let body;
  if (desk.isLoading && !order) {
    body = (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        color="$primary"
        testID="brand-order-loading"
      />
    );
  } else if (desk.error && !order) {
    body = (
      <YStack gap={12} alignItems="flex-start" testID="brand-order-error">
        <Text role="alert" fontSize={13} color="$danger">
          {desk.error}
        </Text>
        <DuncitButton
          label={t('mweb.brandOrders.retry')}
          variant="outline"
          size="sm"
          testID="brand-order-retry"
          onPress={desk.retry}
        />
      </YStack>
    );
  } else if (order) {
    body = (
      <YStack gap={16}>
        <SurfaceCard gap={8} testID="brand-order-summary">
          <XStack alignItems="center" justifyContent="space-between" gap={8} flexWrap="wrap">
            <Text fontSize={16} fontWeight="700" color="$color">
              {t('mweb.brandOrders.orderNo', { vars: { no: order.order_no } })}
            </Text>
            <OrderStatusChip status={order.fulfilment_status} testID="brand-order-status" />
          </XStack>
          <Text fontSize={13} color="$muted">
            {t('mweb.brandOrders.buyer')}: {order.buyer_name} ·{' '}
            {t('mweb.brandOrders.placedOn', { vars: { date: formatDateTime(order.created_at) } })}
          </Text>
          {order.cancelled_at ? (
            <Text role="status" fontSize={13} color="$color" testID="brand-order-cancelled">
              {t('mweb.brandOrders.cancelled')}
            </Text>
          ) : null}
        </SurfaceCard>
        <SurfaceCard gap={12}>
          <Text role="heading" fontSize={14} fontWeight="700" color="$color">
            {t('mweb.brandOrders.shipment')}
          </Text>
          <BrandOrderShipment order={order} />
          <BrandOrderActions
            order={order}
            busy={desk.busy}
            onRefresh={desk.refreshTracking}
            onDocument={desk.document}
            onSaveAddress={desk.saveAddress}
          />
        </SurfaceCard>
        <SurfaceCard gap={12}>
          <Text role="heading" fontSize={14} fontWeight="700" color="$color">
            {t('mweb.brandOrders.progress')}
          </Text>
          <OrderTrackingTimeline
            steps={buildOrderTimeline(order, t)}
            testID="brand-order-timeline"
          />
        </SurfaceCard>
        <SurfaceCard>
          <BrandOrderItems order={order} />
        </SurfaceCard>
      </YStack>
    );
  } else {
    body = (
      <Text role="alert" fontSize={13} color="$muted" testID="brand-order-not-found">
        {t('mweb.brandOrders.notFound')}
      </Text>
    );
  }

  const content = (
    <YStack gap={16}>
      {desk.notice ? (
        <Text
          testID="brand-order-notice"
          role={desk.notice.tone === 'error' ? 'alert' : 'status'}
          fontSize={13}
          color={desk.notice.tone === 'error' ? '$danger' : '$success'}
        >
          {desk.notice.text}
        </Text>
      ) : null}
      {body}
    </YStack>
  );
  const bookBar =
    order && brandOrderActions(order).book ? (
      <DuncitButton
        label={t(order.last_error ? 'mweb.brandOrders.retryBooking' : 'mweb.brandOrders.book')}
        size="lg"
        fullWidth
        icon={<MaterialIcons name="local-shipping" size={18} color={onPrimary} />}
        disabled={desk.busy}
        testID="brand-order-book"
        onPress={desk.book}
      />
    ) : null;

  return (
    <StackScreen title={t('mweb.brandOrders.detailTitle')} testID="brand-order-detail-screen">
      {bookBar ? (
        <PinnedScroll barTestID="brand-order-book-bar" bar={bookBar}>
          {content}
        </PinnedScroll>
      ) : (
        <RefreshScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={PAGE_CONTENT}
        >
          {content}
        </RefreshScrollView>
      )}
    </StackScreen>
  );
}
