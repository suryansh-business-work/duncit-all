import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { dock, spacing } from '@duncit/auth-tokens';

import { RiseStack } from '@/animations/RiseStack';
import { RollingNumber } from '@/animations/RollingNumber';
import { CartPodGroup } from '@/components/cart/CartPodGroup';
import { CartTabs, type CartTab } from '@/components/cart/CartTabs';
import { FLOATING_SURFACE } from '@/components/FloatingBar';
import { WishlistTab } from '@/components/cart/WishlistTab';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TabScreen } from '@/components/TabScreen';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useTranslation } from '@/hooks/useTranslation';
import { cartLineKey, groupLinesByPod, selectCartTotal, useCartStore } from '@/stores/cart.store';
import { useWishlistStore } from '@/stores/wishlist.store';
import type { RootStackParamList } from '@/navigation/types';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useShopOrdering } from '@/hooks/useShopOrdering';
import { canOrderAll } from '@duncit/utils';

/** The Cart tab's body: every product added from any Pod Shop, grouped by pod. */
function CartBody({ onExploreShop }: Readonly<{ onExploreShop: () => void }>) {
  const { t } = useTranslation();
  const clearLabel = t('mweb.cart.clear');
  const lines = useCartStore((s) => s.lines);
  const setLine = useCartStore((s) => s.setLine);
  const removeLine = useCartStore((s) => s.removeLine);
  const clearAll = useCartStore((s) => s.clearAll);
  const total = useCartStore(selectCartTotal);
  const moveFromCart = useWishlistStore((s) => s.moveFromCart);
  const groups = useMemo(() => groupLinesByPod(lines), [lines]);

  if (groups.length === 0) {
    return (
      <EmptyState
        testID="cart-empty"
        icon="shopping-cart"
        title={t('mweb.cart.empty')}
        hint={t('mweb.cart.emptyBody')}
        actionLabel={t('mweb.cart.exploreShop')}
        onAction={onExploreShop}
        actionTestID="cart-explore-shop"
      />
    );
  }
  return (
    <RiseStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen}>
      {groups.map(([podId, group]) => (
        <CartPodGroup
          key={podId}
          podId={podId}
          podTitle={group.title}
          lines={group.lines}
          onSetQuantity={(line, quantity) => setLine(line, quantity)}
          onRemove={(line) => removeLine(podId, cartLineKey(line))}
          onMoveToWishlist={(line) => {
            moveFromCart(line).catch(() => undefined);
          }}
        />
      ))}
      <SurfaceCard>
        <XStack justifyContent="space-between" alignItems="center">
          <Text fontSize={14} color="$muted">
            {t('mweb.cart.total')}
          </Text>
          <RollingNumber
            testID="cart-total"
            value={`₹${total}`}
            fontSize={18}
            lineHeight={24}
            fontWeight="700"
            color="$color"
          />
        </XStack>
      </SurfaceCard>
      <XStack
        testID="cart-clear"
        role="button"
        tabIndex={0}
        aria-label={clearLabel}
        onPress={clearAll}
        alignSelf="center"
        paddingHorizontal={16}
        paddingVertical={spacing.sm}
        pressStyle={PRESS_STYLE.row}
      >
        <Text fontSize={14} fontWeight="600" color="$accent">
          {clearLabel}
        </Text>
      </XStack>
    </RiseStack>
  );
}

/** The cart screen: the Cart (paid together as ONE product payment; delivery
 * is still quoted per warehouse at checkout) and the Wishlist (products moved
 * out of the cart for later). RN twin of mWeb's CartPage. */
export function CartScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const [tab, setTab] = useState<CartTab>('cart');
  const lines = useCartStore((s) => s.lines);
  const hasItems = lines.length > 0;
  const ordering = useShopOrdering();
  const orderable = canOrderAll(
    ordering,
    lines.map((line) => line.product_id),
  );
  const bottomSpace = useBottomNavSpace();
  // The checkout bar floats just above the floating bottom nav.
  const barBottom = useBottomNavSpace(8);
  const barRoom = useMeasuredHeight();
  const showCheckout = tab === 'cart' && hasItems;
  const exploreShop = () => navigation.navigate('Shop');

  return (
    <TabScreen testID="cart-screen">
      {/* A tab, not a pushed screen, so there is no back-bar to carry the title
          and no safe-area strip below — mWeb's CartPage puts its heading in the
          page for the same reason, and the bar has to be cleared here. */}
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          paddingBottom: bottomSpace + (showCheckout ? barRoom.height : 0),
        }}
      >
        <Text
          role="heading"
          paddingHorizontal={spacing.screen}
          paddingTop={12}
          fontSize={20}
          fontWeight="600"
          color="$color"
        >
          {t('mweb.cart.title')}
        </Text>
        <CartTabs value={tab} onChange={setTab} />
        {tab === 'cart' ? (
          <CartBody onExploreShop={exploreShop} />
        ) : (
          <WishlistTab onExploreShop={exploreShop} />
        )}
      </RefreshScrollView>
      {/* ONE cart-wide checkout — every line pays in a single product payment,
          pinned above the bottom nav while the lines scroll. */}
      {showCheckout ? (
        <YStack
          testID="cart-checkout-bar"
          position="absolute"
          left={dock.inset}
          right={dock.inset}
          bottom={barBottom}
          padding={spacing.md}
          onLayout={barRoom.onLayout}
          {...FLOATING_SURFACE}
        >
          {orderable ? null : (
            <Text
              testID="cart-soon-note"
              fontSize={12}
              color="$muted"
              textAlign="center"
              marginBottom={8}
            >
              {t('mweb.shop.comingSoonNote')}
            </Text>
          )}
          <PrimaryButton
            testID="cart-checkout"
            label={orderable ? t('mweb.cart.checkout') : t('mweb.shop.comingSoon')}
            disabled={!orderable}
            onPress={() => navigation.navigate('ProductCheckout')}
          />
        </YStack>
      ) : null}
    </TabScreen>
  );
}
