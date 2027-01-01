import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SWIPE_MENU, swipeDestination, swipeDirection, type SwipeDirection } from '@duncit/utils';

import type { TabParamList } from '@/navigation/tabs';
import type { RootStackParamList } from '@/navigation/types';

/** The side strips the phone reads for its own Back swipe. */
const EDGE = 24;

interface Props {
  children: ReactNode;
  onSwipe: (way: SwipeDirection) => void;
}

/**
 * A one-finger sideways swipe over a whole page. The pan claims only clearly
 * horizontal drags, so lists still scroll, and a row that scrolls sideways
 * cancels it and keeps the finger.
 */
export function PageSwipe({ children, onSwipe }: Readonly<Props>) {
  const pan = Gesture.Pan()
    .runOnJS(true)
    .withTestId('page-swipe')
    .hitSlop({ left: -EDGE, right: -EDGE })
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd((event, success) => {
      const way = success ? swipeDirection(event.translationX, event.translationY) : null;
      if (way) onSwipe(way);
    });

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.fill} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}

/** A tab page's swipe: one step along the bar, the account menu past either end. */
export function TabSwipe({ children, tab }: Readonly<{ children: ReactNode; tab: string }>) {
  const navigation = useNavigation<NavigationProp<RootStackParamList & TabParamList>>();

  const onSwipe = (way: SwipeDirection) => {
    // The navigator's own list, so the cart counts only while it is on the bar.
    const to = swipeDestination(navigation.getState()?.routeNames ?? [], tab, way);
    if (to === SWIPE_MENU) navigation.navigate('Menu');
    else if (to) navigation.navigate(to as keyof TabParamList);
  };

  return <PageSwipe onSwipe={onSwipe}>{children}</PageSwipe>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
