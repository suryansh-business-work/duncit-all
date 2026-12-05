import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/**
 * How Ask Duncit moves, twin of mWeb's askMotion: a bubble or an approval card
 * rises into place once when it appears, and the typing dots take turns to
 * hop while the assistant works. Nothing moves for someone who asked the device
 * for less motion. The timings match the MUI theme mWeb reads them from.
 */

/** MUI `transitions.duration.standard`, the rise. */
export const RISE_MS = 300;
/** MUI `transitions.duration.shortest`, the beat between two dots. */
export const DOT_BEAT_MS = 150;
/** MUI `transitions.duration.complex` × 3, one dot's full hop. */
export const DOT_HOP_MS = 1125;
/** How far a bubble rises from, and how high a dot hops. */
const RISE_FROM = 12;
const HOP_HEIGHT = 4;

/** Opacity and lift for a view that rises in once, on mount. */
export function useRiseIn() {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return undefined;
    }
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: RISE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [progress, reduceMotion]);
  return {
    opacity: progress,
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [RISE_FROM, 0] }) },
    ],
  };
}

/** One typing dot's lift, starting `index` beats after the first. */
export function useDotHop(index: number) {
  const reduceMotion = useReduceMotion();
  const lift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      // Still, and fully visible, as mWeb draws them for the same setting.
      lift.setValue(1);
      return undefined;
    }
    const half = DOT_HOP_MS / 4;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(DOT_BEAT_MS * index),
        Animated.timing(lift, {
          toValue: 1,
          duration: half,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(lift, {
          toValue: 0,
          duration: half,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(DOT_HOP_MS - 2 * half - DOT_BEAT_MS * index),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      lift.setValue(0);
    };
  }, [index, lift, reduceMotion]);
  return {
    opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
    transform: [
      { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -HOP_HEIGHT] }) },
    ],
  };
}
