import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useScreenReader } from '@/hooks/useScreenReader';
import { useBottomBarStore } from '@/stores/bottom-bar.store';

/** MUI `transitions.duration.short`, what mWeb's bar moves with. */
export const BAR_SLIDE_MS = 250;

/**
 * Moves a view `distance` down while the bottom menu is out of the way, and
 * back with it. With a screen reader on the menu never leaves: there is no
 * scroll gesture to bring it back with.
 */
export function useBarSlide(distance: number) {
  const away = useBottomBarStore((s) => s.hidden);
  const screenReader = useScreenReader();
  const reduceMotion = useReduceMotion();
  const hidden = away && !screenReader;
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(slide, {
      toValue: hidden ? 1 : 0,
      duration: reduceMotion ? 0 : BAR_SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [hidden, reduceMotion, slide]);
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [0, distance] });
  return { hidden, style: { transform: [{ translateY }] } };
}
