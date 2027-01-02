import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import {
  CheckoutCard,
  PodShopReturnSheet,
  PodShopReturnWithdrawDialog,
} from '@/components/orders-history';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { useCancelPodShopReturn } from '@/hooks/useCancelPodShopReturn';
import { useOrdersHistory } from '@/hooks/useOrdersHistory';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { groupOrdersByCheckout, groupReturnsByOrder } from '@duncit/utils';
import type { HistoryOrder } from '@/utils/product-orders';

/** My Orders — every Pod Shop order the buyer has placed across all pods
 * (newest first), one card per checkout: its payment, then each shipment with
 * its date and total, the way into its detail screen, fulfilment tracking,
 * cancellation/refund state and returns. RN twin of mWeb's OrdersHistoryPage. */
export function OrdersHistoryScreen() {
  const loadingRegion = useLoadingRegion();
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useOrdersHistory();
  const { orders, returns, isLoading, error, returnsError, reload } = desk;
  const [returnOrder, setReturnOrder] = useState<HistoryOrder | null>(null);
  const [notice, setNotice] = useState('');
  const byOrder = useMemo(() => groupReturnsByOrder(returns), [returns]);
  const paymentById = useMemo(
    () => new Map(desk.payments.map((payment) => [payment.id, payment])),
    [desk.payments],
  );
  const cancel = useCancelPodShopReturn(() => {
    setNotice(t('mweb.podShopReturns.cancelled'));
    reload().catch(() => undefined);
  });

  const retry = (
    <DuncitButton
      label={t('mweb.ordersHistory.retry')}
      variant="outline"
      size="sm"
      testID="orders-retry"
      onPress={() => {
        reload().catch(() => undefined);
      }}
    />
  );

  let body;
  if (isLoading && orders.length === 0) {
    body = (
      <YStack alignItems="center" paddingVertical={48} testID="orders-loading">
        <Spinner {...loadingRegion} size="large" />
      </YStack>
    );
  } else if (error && orders.length === 0) {
    body = (
      <YStack
        gap={12}
        padding={24}
        paddingHorizontal={spacing.screen}
        alignItems="flex-start"
        testID="orders-error"
      >
        <Text role="alert" color="$danger">
          {error}
        </Text>
        {retry}
      </YStack>
    );
  } else if (orders.length === 0) {
    body = (
      <EmptyState
        testID="orders-empty"
        icon="local-shipping"
        title={t('mweb.ordersHistory.empty')}
      />
    );
  } else {
    body = (
      <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen}>
        {groupOrdersByCheckout(orders).map((checkout, index) => (
          <RiseItem key={checkout.key} index={index}>
            <CheckoutCard
              checkout={checkout}
              payment={paymentById.get(checkout.paymentId)}
              paymentLoading={desk.paymentsLoading}
              paymentFailed={desk.paymentsFailed}
              onRetryPayment={() => {
                reload().catch(() => undefined);
              }}
              returnsByOrder={byOrder}
              onOpen={(orderId) => navigation.navigate('OrderDetail', { orderId })}
              onReturn={setReturnOrder}
              onCancelReturn={cancel.ask}
            />
          </RiseItem>
        ))}
      </YStack>
    );
  }

  return (
    <StackScreen title={t('mweb.ordersHistory.myProductOrders')} testID="orders-history-screen">
      <RefreshScrollView flex={1}>
        {notice || cancel.error ? (
          <Text
            testID="orders-notice"
            role={cancel.error ? 'alert' : 'status'}
            paddingHorizontal={spacing.screen}
            paddingTop={12}
            fontSize={13}
            color={cancel.error ? '$danger' : '$color'}
          >
            {cancel.error || notice}
          </Text>
        ) : null}
        {returnsError && orders.length > 0 ? (
          <YStack
            gap={8}
            paddingHorizontal={spacing.screen}
            paddingTop={12}
            testID="orders-returns-error"
          >
            <Text role="alert" fontSize={13} color="$danger">
              {returnsError}
            </Text>
            {retry}
          </YStack>
        ) : null}
        {body}
      </RefreshScrollView>
      <PodShopReturnSheet
        order={returnOrder}
        onClose={() => setReturnOrder(null)}
        onRequested={() => {
          setNotice(t('mweb.podShopReturns.requested'));
          reload().catch(() => undefined);
        }}
      />
      <PodShopReturnWithdrawDialog cancel={cancel} />
    </StackScreen>
  );
}
