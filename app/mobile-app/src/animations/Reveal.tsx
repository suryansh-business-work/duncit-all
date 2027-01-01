import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { motion } from '@duncit/auth-tokens';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Later places arrive together, so a long list never keeps the reader waiting. */
const LAST_STEP = 5;

interface RevealProps {
  children: ReactNode;
  /** Its place in the entrance: it fades and rises in that turn. Without it, it is just there. */
  enter?: number;
  /** Retained for call-site compatibility; no longer drives a stagger. */
  index?: number;
  /** Retained for call-site compatibility; no longer drives a scale-in. */
  scale?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The fade-and-rise of one piece of a page, on the native driver. mWeb twin: Entrance. */
function Rise({ enter, children, style, testID }: Readonly<RevealProps & { enter: number }>) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: motion.base,
      delay: Math.min(enter, LAST_STEP) * motion.stagger,
      easing: Easing.bezier(...motion.standard),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [enter, progress]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [motion.rise, 0] });
  return (
    <Animated.View
      style={[style, { opacity: progress, transform: [{ translateY }] }]}
      testID={testID}
    >
      {children}
    </Animated.View>
  );
}

/**
 * A piece of a page. Content renders at once unless it is given a place in the
 * entrance (`enter`) and the reader has not asked for less motion.
 */
export function Reveal(props: Readonly<RevealProps>) {
  const reduceMotion = useReduceMotion();
  const { enter, children, style, testID } = props;
  if (enter !== undefined && !reduceMotion) return <Rise {...props} enter={enter} />;
  return (
    <View style={style} testID={testID}>
      {children}
    </View>
  );
}
