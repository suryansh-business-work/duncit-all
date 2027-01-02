import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { BrandOrderRow } from '@/components/brand-orders/BrandOrderRow';
import { BrandOrdersFilters } from '@/components/brand-orders/BrandOrdersFilters';
import { DeskPager } from '@/components/brand-studio/DeskPager';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useBrandOrders } from '@/hooks/useBrandOrders';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Brand Studio → Brand Orders (/products/orders): the Pod Shop orders of the
 * partner's own brands, newest first, a page at a time — searchable by order
 * no., buyer or AWB and filterable by status. Pressing an order opens it.
 * mWeb twin: pages/brand-orders-page.
 */
export function BrandOrdersScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useBrandOrders();

  let body;
  if (desk.isLoading && desk.rows.length === 0) {
    body = (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        color="$primary"
        testID="brand-orders-loading"
      />
    );
  } else if (desk.error && desk.rows.length === 0) {
    body = (
      <YStack gap={12} alignItems="flex-start" testID="brand-orders-error">
        <Text role="alert" fontSize={13} color="$danger">
          {desk.error}
        </Text>
        <DuncitButton
          label={t('mweb.brandOrders.retry')}
          variant="outline"
          size="sm"
          testID="brand-orders-retry"
          onPress={desk.retry}
        />
      </YStack>
    );
  } else if (desk.rows.length === 0) {
    body = (
      <EmptyState
        testID="brand-orders-empty"
        icon="local-shipping"
        title={t(desk.filtered ? 'mweb.brandOrders.emptyFiltered' : 'mweb.brandOrders.empty')}
      />
    );
  } else {
    body = (
      <YStack gap={12}>
        <YStack gap={spacing.cardGap} testID="brand-orders-list">
          {desk.rows.map((order, index) => (
            <RiseItem key={order.id} index={index}>
              <BrandOrderRow
                order={order}
                onOpen={() => navigation.navigate('BrandOrderDetail', { id: order.id })}
              />
            </RiseItem>
          ))}
        </YStack>
        <DeskPager
          page={desk.page}
          pages={desk.pages}
          onPage={desk.setPage}
          testID="brand-orders-pager"
        />
      </YStack>
    );
  }

  return (
    <StackScreen title={t('mweb.studioOptions.brandOrders')} testID="brand-orders-screen">
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <YStack gap={16}>
          <BrandOrdersFilters
            search={desk.search}
            status={desk.status}
            onSearch={desk.setSearch}
            onStatus={desk.setStatus}
          />
          {body}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
