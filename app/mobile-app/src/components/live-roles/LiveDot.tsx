import { useEffect, useRef } from 'react';
import { Animated, type ViewStyle } from 'react-native';
import { motion, radii } from '@duncit/auth-tokens';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';

const SIZE = 8;
const FAINT = 0.3;

/** The green dot beside a live line: it breathes, unless less motion is asked for. */
export function LiveDot() {
  const { success } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    const fade = (toValue: number) =>
      Animated.timing(opacity, { toValue, duration: motion.slide, useNativeDriver: true });
    const run = Animated.loop(Animated.sequence([fade(FAINT), fade(1)]));
    run.start();
    return () => {
      run.stop();
      opacity.setValue(1);
    };
  }, [opacity, reduceMotion]);
  const dot: ViewStyle = {
    width: SIZE,
    height: SIZE,
    borderRadius: radii.pill,
    backgroundColor: success,
  };
  return <Animated.View style={[dot, { opacity }]} />;
}
