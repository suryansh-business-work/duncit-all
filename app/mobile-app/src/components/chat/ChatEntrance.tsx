import { useEffect, useState, type ReactNode } from 'react';
import { Animated } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

const DURATION = 220;

interface Props {
  /** `rise`: a new line slides up. `pop`: a new reaction grows into place. */
  kind: 'rise' | 'pop';
  children: ReactNode;
}

/** Brings something new in; with reduced motion it only fades. */
export function ChatEntrance({ kind, children }: Readonly<Props>) {
  const reduce = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: DURATION, useNativeDriver: true }).start();
  }, [progress]);

  const from = (moving: number, still: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [reduce ? still : moving, still] });
  const transform = kind === 'rise' ? [{ translateY: from(16, 0) }] : [{ scale: from(0.6, 1) }];

  return <Animated.View style={{ opacity: progress, transform }}>{children}</Animated.View>;
}
