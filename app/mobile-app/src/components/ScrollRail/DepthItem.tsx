import { useState, type ReactNode } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';
import { motion } from '@duncit/auth-tokens';

interface Props {
  children: ReactNode;
  /** How far the row has been scrolled sideways. */
  scrollX: Animated.Value;
  /** The row's own padding: an entry that far from the edge is in the reading place. */
  inset: number;
  testID: string;
}

/**
 * One entry of a sideways row with depth: full size in the reading place, a
 * little smaller and fainter on its way in or out. mWeb twin: DepthItem.
 */
export function DepthItem({ children, scrollX, inset, testID }: Readonly<Props>) {
  const [box, setBox] = useState<{ x: number; width: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setBox({ x, width });
  };
  const toward = (there: number, away: number) =>
    box && box.width > 0
      ? scrollX.interpolate({
          inputRange: [box.x - inset - box.width, box.x - inset, box.x - inset + box.width],
          outputRange: [away, there, away],
          extrapolate: 'clamp',
        })
      : there;
  return (
    <Animated.View
      testID={testID}
      onLayout={onLayout}
      style={{
        opacity: toward(1, motion.depthFade),
        transform: [{ scale: toward(1, motion.depthScale) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
