import type { ReactNode } from 'react';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dock, spacing } from '@duncit/auth-tokens';

import { useBarSlide } from '@/components/BottomNav';
import { BOTTOM_NAV_BASE_HEIGHT } from '@/hooks/useBottomNavSpace';

/** Where the waiting cards stand: just above the menu, one over the other. mWeb twin: ToastStack. */
export function ToastStack({
  onTabs,
  children,
}: Readonly<{ onTabs: boolean; children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const slide = useBarSlide(BOTTOM_NAV_BASE_HEIGHT);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        {
          position: 'absolute',
          left: dock.inset,
          right: dock.inset,
          bottom: insets.bottom + (onTabs ? BOTTOM_NAV_BASE_HEIGHT : dock.gap) + spacing.sm,
          gap: spacing.sm,
        },
        // Goes down with the menu while a scroll has put it away.
        onTabs ? slide.style : undefined,
      ]}
    >
      {children}
    </Animated.View>
  );
}
