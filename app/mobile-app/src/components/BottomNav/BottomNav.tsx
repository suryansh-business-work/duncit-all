import { useEffect } from 'react';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Animated } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, YStack } from 'tamagui';
import { dock } from '@duncit/auth-tokens';
import { cartBadgeLabel } from '@duncit/utils';

import { BOTTOM_NAV_BASE_HEIGHT } from '@/hooks/useBottomNavSpace';
import { useComingSoonCity } from '@/hooks/useComingSoonCity';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { TAB_CONFIG } from '@/navigation/tabs';
import { useBottomBarStore } from '@/stores/bottom-bar.store';
import { selectCartCount, useCartStore } from '@/stores/cart.store';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { FloatingDock } from './FloatingDock';
import { useBarSlide } from './useBarSlide';
import { useCartBump } from './useCartBump';

/** Past its own height, so its shadow leaves the screen too. */
const SHADOW_ROOM = 16;

/**
 * How much is in the basket, on the Cart tab's icon. The other four pass 0 and
 * draw nothing, so one component covers the whole bar — the count is the only
 * thing the header entry point carried that the bar had to inherit.
 */
function TabBadge({ count }: Readonly<{ count: number }>) {
  if (count <= 0) return null;
  return (
    <YStack
      testID="tab-bar-cart-count"
      position="absolute"
      top={-4}
      right={4}
      minWidth={16}
      height={16}
      paddingHorizontal={3}
      alignItems="center"
      justifyContent="center"
      borderRadius={999}
      backgroundColor="$accent"
    >
      <Text fontSize={9} fontWeight="700" color="$onPrimary">
        {cartBadgeLabel(count)}
      </Text>
    </YStack>
  );
}

/**
 * The floating tab bar (see `FloatingDock`), the same as mWeb's BottomNav. Used
 * as React Navigation's custom `tabBar`. It slides away while the page under it
 * is scrolled down (see `BarScroll`).
 *
 * It draws whatever the navigator registered, and every tab is `flex: 1` — so
 * with products switched off, where `MainTabs` never registers the Cart, the
 * remaining four spread across the whole bar instead of leaving a gap.
 */
export function BottomNav({ state, navigation }: Readonly<BottomTabBarProps>) {
  const insets = useSafeAreaInsets();
  const { muted, color } = useThemeColors();
  const { t } = useTranslation();
  const cartCount = useCartStore(selectCartCount);
  const cartBump = useCartBump();
  const comingSoon = useComingSoonCity();
  const slide = useBarSlide(BOTTOM_NAV_BASE_HEIGHT + insets.bottom + SHADOW_ROOM);
  const shown = state.routes.filter((route) => TAB_CONFIG.some((t) => t.name === route.name));
  const open = shown.findIndex((route) => route.key === state.routes[state.index]?.key);
  // The badge is a bare number; the tab's name says what it counts. It starts
  // with the visible label (WCAG 2.5.3), and an empty cart keeps the plain name.
  const cartCountLabel =
    cartCount === 1
      ? t('mweb.cart.navCountOne')
      : t('mweb.cart.navCountMany', { vars: { count: cartCount } });

  // A tab always opens with the menu in place.
  const tab = state.routes[state.index]?.name;
  const show = useBottomBarStore((s) => s.show);
  useEffect(() => {
    show();
  }, [tab, show]);

  // A "Coming soon" city's Home has nowhere to send the bar until it launches.
  if (comingSoon && tab === 'HomeTab') return null;

  return (
    <Animated.View
      testID="tab-bar-slide"
      pointerEvents={slide.hidden ? 'none' : 'auto'}
      style={[
        { position: 'absolute', left: 0, right: 0, bottom: insets.bottom + dock.gap },
        slide.style,
      ]}
    >
      <FloatingDock testID="tab-bar" index={open} count={shown.length}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const cfg = TAB_CONFIG.find((t) => t.name === route.name);
          if (!cfg) return null;
          const isCart = cfg.name === 'Cart';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <YStack
              key={route.key}
              testID={`tab-bar-${cfg.name}`}
              // A tab with a selected state, not a toggle button: `aria-pressed`
              // never reached a native screen reader, `aria-selected` does.
              role="tab"
              aria-label={isCart && cartCount > 0 ? cartCountLabel : t(cfg.labelKey)}
              aria-selected={focused}
              tabIndex={0}
              onPress={onPress}
              flex={1}
              alignItems="center"
              justifyContent="center"
              height={dock.height - dock.padding * 2}
              pressStyle={PRESS_STYLE.control}
            >
              {/* The Cart glyph lifts and settles when something is added. */}
              <Animated.View style={isCart ? { transform: [{ scale: cartBump }] } : undefined}>
                <YStack
                  width={44}
                  height={dock.iconBox}
                  alignItems="center"
                  justifyContent="center"
                >
                  <MaterialIcons name={cfg.icon} size={dock.icon} color={focused ? color : muted} />
                  <TabBadge count={isCart ? cartCount : 0} />
                </YStack>
              </Animated.View>
              <Text
                fontSize={dock.labelSize}
                lineHeight={dock.labelLine}
                fontWeight="600"
                color={focused ? '$color' : '$muted'}
              >
                {t(cfg.labelKey)}
              </Text>
            </YStack>
          );
        })}
      </FloatingDock>
    </Animated.View>
  );
}
