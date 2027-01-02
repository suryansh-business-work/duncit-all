import { useCallback, useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Separator, Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { GIFT_CARD_ORDER_POLL_MS, giftCardOrderSteps, isGiftCardOrderLive } from '@duncit/utils';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { GiftCardVisual } from '@/components/gift-cards';
import { GiftCardOrderStatus } from '@/components/gift-cards/GiftCardOrdersList';
import { GiftCardOrderTracking } from '@/components/gift-cards/GiftCardOrderTracking';
import { GiftCardSummaryRow } from '@/components/gift-cards/GiftCardSummaryRow';
import { GiftCardScopeType } from '@/generated/graphql/graphql';
import { MobileMyGiftCardOrderDocument } from '@/graphql/gift-cards';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import { formatMoney } from '@/utils/checkout-math';
import type { RootStackParamList } from '@/navigation/types';
import { RefreshScrollView, useRefreshRegistration } from '@/components/PullToRefresh';

type Order = ResultOf<typeof MobileMyGiftCardOrderDocument>['myGiftCardOrder'];

/**
 * One gift card order — status, progress, for printed cards the courier and
 * every scan, and what was paid. Re-reads itself while the order is still moving.
 * The order emails and WhatsApp messages deep-link here. mWeb twin: GiftCardOrderPage.
 */
export function GiftCardOrderScreen() {
  const { t } = useTranslation();
  const { orderNo } = useRoute<RouteProp<RootStackParamList, 'GiftCardOrder'>>().params;
  const [order, setOrder] = useState<Order | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await graphqlRequest(
        MobileMyGiftCardOrderDocument,
        { order_no: orderNo },
        { auth: true },
      );
      setOrder(data.myGiftCardOrder);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orderNo]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);
  useRefreshRegistration(load);

  const live = !!order && isGiftCardOrderLive(order);
  // Re-read while the order can still change; an order at rest is left alone.
  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(() => load().catch(() => undefined), GIFT_CARD_ORDER_POLL_MS);
    return () => clearInterval(timer);
  }, [live, load]);

  const money = (n: number) => formatMoney(order?.currency_symbol ?? '₹', n);
  let body;
  if (order) {
    body = (
      <YStack gap={16}>
        <XStack justifyContent="flex-end">
          <GiftCardOrderStatus order={order} testID="gift-card-order-status" />
        </XStack>
        <GiftCardVisual
          theme={{
            scope_type: GiftCardScopeType.Shop,
            scope_name: '',
            design_name: order.design_name,
          }}
          imageUrl=""
          artworkFrontUrl={order.design_front_url}
          artworkBackUrl={order.design_back_url}
          amountLabel={money(order.amount)}
          sealedLabel={t('mweb.giftCards.sealedOrdered')}
          minHeight={180}
        />
        <XStack testID="gift-card-order-progress" gap={spacing.sm} flexWrap="wrap">
          {giftCardOrderSteps(order).map((step) => (
            <Text
              key={step.id}
              fontSize={12}
              fontWeight={step.done ? '700' : '400'}
              color={step.done ? '$primary' : '$muted'}
            >
              {t(step.labelKey)}
            </Text>
          ))}
        </XStack>
        {order.delivery_mode === 'PHYSICAL' ? <GiftCardOrderTracking order={order} /> : null}
        <SurfaceCard gap={8}>
          <GiftCardSummaryRow
            testID="gift-card-order-cards"
            label={t('mweb.giftCards.totalCards', {
              vars: { n: order.quantity, amount: money(order.amount) },
            })}
            value={money(order.cards_value)}
          />
          {order.shipping_fee > 0 ? (
            <GiftCardSummaryRow
              testID="gift-card-order-fee"
              label={t('mweb.giftCards.totalDelivery')}
              value={money(order.shipping_fee)}
            />
          ) : null}
          <Separator />
          <GiftCardSummaryRow
            testID="gift-card-order-total"
            bold
            label={t('mweb.giftCards.checkoutTotal')}
            value={money(order.total)}
          />
          {order.recipient_email ? (
            <GiftCardSummaryRow
              testID="gift-card-order-sent-to"
              label={t('mweb.giftCards.sentTo')}
              value={order.recipient_email}
            />
          ) : null}
        </SurfaceCard>
        {live ? (
          <NoticeCard
            testID="gift-card-order-live"
            tone="note"
            title={t('mweb.giftCards.orderLiveHint')}
          />
        ) : null}
      </YStack>
    );
  } else if (failed) {
    body = (
      <Text testID="gift-card-order-error" role="alert" fontSize={13} color="$danger">
        {t('mweb.giftCards.orderNotFound')}
      </Text>
    );
  } else {
    body = (
      <YStack alignItems="center" paddingVertical={32}>
        <Spinner testID="gift-card-order-loading" size="large" color="$primary" />
      </YStack>
    );
  }

  return (
    <StackScreen
      title={t('mweb.giftCards.orderTitle', { vars: { order: orderNo } })}
      testID="gift-card-order-screen"
    >
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {body}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
