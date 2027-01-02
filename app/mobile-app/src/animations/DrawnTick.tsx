import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { motion } from '@duncit/auth-tokens';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  size: number;
  /** Screen-reader name, e.g. "Payment successful". */
  label: string;
}

/**
 * The success mark, in the theme's colour: the ring pops in, then the tick is drawn left to right. Only
 * transform and opacity move: the tick is uncovered by a window sliding one way
 * while its picture slides the other. mWeb twin: PaymentLottie's success check.
 */
export function DrawnTick({ size, label }: Readonly<Props>) {
  const reduceMotion = useReduceMotion();
  const { primary } = useThemeColors();
  const stroke = { stroke: primary, strokeWidth: 4, fill: 'none' } as const;
  const ring = useRef(new Animated.Value(0)).current;
  const draw = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      ring.setValue(1);
      draw.setValue(1);
      return undefined;
    }
    const timed = (value: Animated.Value, curve: readonly [number, number, number, number]) =>
      Animated.timing(value, {
        toValue: 1,
        duration: motion.slide,
        easing: Easing.bezier(...curve),
        useNativeDriver: true,
      });
    const run = Animated.sequence([timed(ring, motion.spring), timed(draw, motion.standard)]);
    run.start();
    return () => run.stop();
  }, [reduceMotion, ring, draw]);

  const scale = ring.interpolate({ inputRange: [0, 1], outputRange: [motion.depthFade, 1] });
  const windowX = draw.interpolate({ inputRange: [0, 1], outputRange: [-size, 0] });
  const pictureX = draw.interpolate({ inputRange: [0, 1], outputRange: [size, 0] });
  const box = { width: size, height: size };

  return (
    <View
      testID="drawn-tick"
      accessible
      accessibilityRole="image"
      role="img"
      aria-label={label}
      style={box}
    >
      <Animated.View style={[styles.layer, { opacity: ring, transform: [{ scale }] }]}>
        <Svg width={size} height={size} viewBox="0 0 60 60">
          <Circle cx={30} cy={30} r={26} {...stroke} />
        </Svg>
      </Animated.View>
      <View style={[styles.layer, styles.clip, box]}>
        <Animated.View style={[styles.clip, box, { transform: [{ translateX: windowX }] }]}>
          <Animated.View style={{ transform: [{ translateX: pictureX }] }}>
            <Svg width={size} height={size} viewBox="0 0 60 60">
              <Path
                d="M18 31 L27 40 L43 22"
                {...stroke}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0 },
  clip: { overflow: 'hidden' },
});
